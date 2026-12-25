import json
from pathlib import Path
from typing import Literal

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from .routing import CLASSES, DEFAULT, Profiles, destinations

DATA = Path(__file__).resolve().parents[2] / "data/processed"
FIELDS = ("emergency_24x7", "ct_scan", "neurosurgeon")
LABELS = ("reachable", "tight", "beyond", "no_route")


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    call: float = Field(5, ge=0, le=30)
    scene: float = Field(15, ge=0, le=45)
    limit: float = Field(60, ge=30, le=120)
    cut: float = Field(0, ge=0, le=40, description="Night/rain reduction in percent")
    trunk: float = Field(50, ge=5, le=100)
    primary: float = Field(40, ge=5, le=100)
    secondary: float = Field(35, ge=5, le=100)
    tertiary: float = Field(30, ge=5, le=100)
    other: float = Field(20, ge=5, le=100)


class Scenario(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["any", "capable"] = "capable"
    include_unverified: bool = False
    added_bases: list[str] = Field(default_factory=list)
    upgraded_hospitals: list[str] = Field(default_factory=list)
    settings: Settings = Field(default_factory=Settings)


def status(h):
    values = [h[k] for k in FIELDS]
    if "no" in values:
        return "not_capable"
    return "capable" if all(v == "yes" for v in values) else "unverified"


def minimum(matrix, indices):
    if not indices:
        return np.full(matrix.shape[1], np.inf)
    return matrix[indices].min(axis=0)


def categories(times, limit):
    tight = min(45, limit * 0.75)
    return np.select(
        [~np.isfinite(times), times > limit, times >= tight], [3, 2, 1], default=0
    )


def nullable(x):
    return float(x) if np.isfinite(x) else None


class Engine:
    def __init__(self, facilities, points, profiles):
        self.facilities = facilities
        self.bases = facilities["bases"]
        self.hospitals = facilities["hospitals"]
        self.destinations = destinations(self.bases, self.hospitals)
        self.points = points
        self.km = np.array([p["properties"]["km"] for p in points])
        self.profiles = profiles
        self.candidates = {s["id"] for s in self.bases if s["candidate"]}
        self.upgrades = {h["id"] for h in self.hospitals if status(h) != "capable"}

    @classmethod
    def load(cls, folder=DATA):
        def read(name):
            return json.loads((folder / name).read_text(encoding="utf8"))

        facilities = read("facilities.json")
        points = read("points.geojson")["features"]
        manifest = read("manifest.json")
        profiles = Profiles(folder, facilities)
        if (
            manifest["points"] != len(points)
            or tuple(manifest["speeds"]) != DEFAULT
            or manifest["osm_dates"] != facilities["osm_dates"]
        ):
            raise ValueError("Rebuild mismatched processed data")
        rows = dict(
            bases=facilities["bases"],
            destinations=destinations(facilities["bases"], facilities["hospitals"]),
        )
        if manifest["hospitals"] != [h["id"] for h in facilities["hospitals"]]:
            raise ValueError("Invalid hospital inventory")
        for key, array in zip(rows, profiles(DEFAULT), strict=True):
            ids = [s["id"] for s in rows[key]]
            if (
                ids != manifest[key]
                or len(ids) != len(set(ids))
                or array.shape != (len(ids), len(points))
            ):
                raise ValueError(f"Invalid {key} row order or matrix shape")
        return cls(facilities, points, profiles)

    def meta(self):
        counts = {
            k: sum(status(h) == k for h in self.hospitals)
            for k in ("capable", "not_capable", "unverified")
        }
        dates = sorted({s["source_date"] for s in self.bases + self.hospitals})
        return {
            "defaults": Settings().model_dump(),
            "osm_dates": self.facilities["osm_dates"],
            "source_dates": dates,
            "points": len(self.points),
            "sampled_km": float(self.km.sum()),
            "hospital_counts": counts,
            "verified": sum(
                all(h[k] != "unknown" for k in FIELDS) for h in self.hospitals
            ),
            "unverified": sum(
                any(h[k] == "unknown" for k in FIELDS) for h in self.hospitals
            ),
            "assumed_bases": sum(
                not b["candidate"] and b["base_status"] == "assumed" for b in self.bases
            ),
            "candidate_bases": len(self.candidates),
            "flagged_ids": [
                s["id"] for s in self.bases + self.hospitals if s["flagged"]
            ],
            "assumptions": [
                "Baseline CHCs are assumed bases and destinations in any mode only. No live dispatch or traffic.",
                "Emergency 24x7, CT and a neurosurgeon are the working definition. Unknown services fail the baseline.",
                "Snap to nearest mapped road vertex. No access time. Review offsets over 500 m.",
                "Night/rain reduction is a percentage. Tight begins at 75% of the limit capped at 45 minutes.",
                "Carriageway km count separately mapped sides of divided roads separately. Costs differ.",
            ],
        }

    def evaluate(self, q):
        bad = (set(q.added_bases) - self.candidates) | (
            set(q.upgraded_hospitals) - self.upgrades
        )
        if bad:
            raise ValueError("Unknown or ineligible option: " + ", ".join(sorted(bad)))
        s = q.settings
        amb, hosp = self.profiles(tuple(getattr(s, k) for k in CLASSES))
        aidx = [
            i
            for i, b in enumerate(self.bases)
            if not b["candidate"] or b["id"] in q.added_bases
        ]
        hidx = [
            i
            for i, h in enumerate(self.hospitals)
            if status(h) == "capable"
            or h["id"] in q.upgraded_hospitals
            or (q.include_unverified and status(h) == "unverified")
        ]
        if q.mode == "any":
            hidx = list(range(len(self.destinations)))
        factor = 1 - s.cut / 100
        a = minimum(amb, aidx) / factor
        h = minimum(hosp, hidx) / factor
        return a, h, s.call + s.scene + a + h, amb, hosp, hidx, aidx

    def coverage(self, q):
        s = q.settings
        a, h, t, amb, hosp, hidx, aidx = self.evaluate(q)

        def closest(matrix, indices, sites):
            if not indices:
                return [None] * len(self.points)
            ids = np.array([sites[i]["id"] for i in indices], dtype=object)
            return ids[matrix[indices].argmin(axis=0)]

        origins = closest(amb, aidx, self.bases)
        destinations = closest(hosp, hidx, self.destinations)
        labels = categories(t, s.limit)
        features = []
        for i, point in enumerate(self.points):
            props = point["properties"]
            features.append(
                {
                    "type": "Feature",
                    "id": point["id"],
                    "geometry": {"type": "LineString", "coordinates": props["path"]},
                    "properties": {
                        "km": props["km"],
                        "midpoint": point["geometry"]["coordinates"],
                        "base_id": origins[i] if np.isfinite(a[i]) else None,
                        "hospital_id": destinations[i] if np.isfinite(h[i]) else None,
                        "ref": props["ref"],
                        "highway": props["highway"],
                        "osmid": props["osmid"],
                        "total": nullable(t[i]),
                        "classification": LABELS[labels[i]],
                        "breakdown": {
                            "call_and_dispatch": s.call,
                            "ambulance_to_crash": nullable(a[i]),
                            "time_at_scene": s.scene,
                            "crash_to_hospital": nullable(h[i]),
                        },
                    },
                }
            )
        return {
            "type": "FeatureCollection",
            "features": features,
            "km_by_class": {
                name: float(self.km[labels == i].sum()) for i, name in enumerate(LABELS)
            },
        }

    def recommend(self, q):
        s = q.settings
        a, h, t, amb, hosp, hidx, _ = self.evaluate(q)

        def rank(sites, rows, base):
            options = []
            for i, site in enumerate(sites):
                if base and (not site["candidate"] or site["id"] in q.added_bases):
                    continue
                if not base and i in hidx:
                    continue
                drive = np.minimum(a if base else h, rows[i] / (1 - s.cut / 100))
                new = s.call + s.scene + (drive if base else a) + (h if base else drive)
                gain = (t > s.limit) & (new <= s.limit)
                finite = np.isfinite(t)
                options.append(
                    {
                        "id": site["id"],
                        "name": site["name"],
                        "flagged": site["flagged"],
                        "newly_within_km": float(self.km[gain].sum()),
                        "minutes_saved": float((t[finite] - new[finite]).sum()),
                    }
                )
            return sorted(
                options,
                key=lambda x: (-x["newly_within_km"], -x["minutes_saved"], x["id"]),
            )[:5]

        return {
            "ambulances": rank(self.bases, amb, True),
            "upgrades": rank(self.hospitals, hosp, False),
            "note": "Compare coverage only. Costs differ. Minutes saved sum over previously routable samples.",
        }
