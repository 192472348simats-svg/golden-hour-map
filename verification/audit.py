"""Repeat Step 5 offline against the archived OSRM responses and committed matrices."""

import csv
import json
import math
from collections import Counter
from statistics import mean, median

import networkx as nx
import numpy as np

from backend.app.engine import DATA, Engine, Scenario, Settings
from backend.app.routing import CLASSES, DEFAULT
from verification.routes import CACHE, HERE, selection


def check(condition, msg):
    if not condition:
        raise ValueError(msg)


def export(name, rows):
    with (HERE / name).open("w", encoding="utf8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def graph():
    # Independently rebuild a NetworkX graph, retaining the fastest parallel edge.
    g = nx.DiGraph()
    with np.load(DATA / "network.npz") as data:
        for u, v, m, k in zip(
            data["u"], data["v"], data["meters"], data["kind"], strict=True
        ):
            minutes = float(m) * 0.06 / DEFAULT[k]
            old = g.get_edge_data(u, v)
            if old is None or minutes < old["minutes"]:
                g.add_edge(
                    int(u), int(v), minutes=minutes, meters=float(m), kind=int(k)
                )
        return g, data["points"]


def drives(engine):
    g, points = graph()
    sites = {s["id"]: s for s in engine.hospitals + engine.bases}
    rows = []
    for row in selection(engine):
        saved = json.loads(
            (CACHE / f"{row['draw']:02}.json").read_text(encoding="utf8")
        )
        check(saved["url"] == row["url"], "Archived origin/destination mismatch")
        payload = saved["response"]
        check(payload["code"] == "Ok", "OSRM request failed")
        route = payload["routes"][0]
        online = route["duration"] / 60
        check(online > 0 and math.isfinite(online), "Invalid driving duration")
        delta = row["model_min"] - online
        site = sites[row["site_id"]]["node"]
        mid = int(points[row["point_id"]])
        start, end = (site, mid) if row["leg"] == "ambulance" else (mid, site)
        path = nx.shortest_path(g, start, end, weight="minutes")
        local = nx.path_weight(g, path, "minutes")
        check(
            math.isclose(row["model_min"], local, abs_tol=1e-8),
            "Shortest path and matrix disagree",
        )
        km = nx.path_weight(g, path, "meters") / 1000
        class_km = [0.0] * len(DEFAULT)
        for u, v in nx.utils.pairwise(path):
            edge = g[u][v]
            class_km[edge["kind"]] += edge["meters"] / 1000
        args = {
            **row,
            **{f"model_{k}_km": d for k, d in zip(CLASSES, class_km, strict=True)},
            "osrm_min": online,
            "signed_delta_min": delta,
            "absolute_delta_min": abs(delta),
            "model_km": km,
            "osrm_km": route["distance"] / 1000,
            "osrm_origin_offset_m": payload["waypoints"][0]["distance"],
            "osrm_destination_offset_m": payload["waypoints"][1]["distance"],
            "checked_utc": saved["checked_utc"],
        }
        rows.append(args)
    check(len({r["point_id"] for r in rows}) == 10, "Expect ten distinct points")
    export("drive_times.csv", rows)
    errors = [r["absolute_delta_min"] for r in rows]
    return dict(
        drives=len(rows),
        mean_absolute_min=mean(errors),
        median_absolute_min=median(errors),
        mean_signed_min=mean(r["signed_delta_min"] for r in rows),
        worst_draw=1 + errors.index(max(errors)),
        worst_absolute_min=max(errors),
        model_longer=sum(r["signed_delta_min"] > 0 for r in rows),
    )


def unknowns(engine):
    with (DATA.parent / "verified/hospitals.csv").open(encoding="utf-8-sig") as f:
        source = list(csv.DictReader(f))
    fields = {
        "emergency_24x7": "emergency_source",
        "ct_scan": "ct_source",
        "neurosurgeon": "neuro_source",
    }
    records = {h["id"]: h for h in engine.hospitals}
    check(
        len(records) == len(source) and set(records) == {h["id"] for h in source},
        "Hospital inventory mismatch",
    )
    missing = []
    for h in source:
        site = records[h["id"]]
        for key, link in fields.items():
            check(
                all(site[k] == h[k] for k in (key, link, "source_date", "name")),
                "Hospital data out of sync",
            )
            if h[key] == "unknown":
                missing.append(
                    dict(
                        hospital_id=h["id"],
                        hospital=h["name"],
                        field=key,
                        value=h[key],
                        evidence_column=link,
                        review_date=h["source_date"],
                        lat=h["lat"],
                        lon=h["lon"],
                        notes=h["notes"],
                    )
                )
            else:
                check(
                    h[key] in ("yes", "no") and h[link].strip() and h["source_date"],
                    "Missing capability evidence",
                )
    missing.sort(
        key=lambda row: (row["hospital"].casefold(), row["hospital_id"], row["field"])
    )
    export("unverified_fields.csv", missing)
    # Assumed origins are a separate source of uncertainty from missing hospital services.
    export(
        "assumed_origins.csv",
        [
            dict(
                id=s["id"],
                name=s["name"],
                role="candidate" if s["candidate"] else "baseline",
                base_status=s["base_status"],
                snap_m=s["snap_m"],
                flagged=s["flagged"],
                location_source=s["source"],
                source_date=s["source_date"],
            )
            for s in engine.bases
            if s["base_status"] == "assumed"
        ],
    )
    return dict(
        unverified_fields=len(missing),
        affected_hospitals=len({r["hospital_id"] for r in missing}),
        by_field=dict(Counter(r["field"] for r in missing)),
    )


def interventions(engine):
    rows = []
    profiles = {
        "default": Settings(),
        "max_cut": Settings(cut=40),
        "changed_speeds": Settings(
            trunk=35,
            primary=45,
            secondary=30,
            tertiary=25,
            other=15,
            limit=50,
            scene=20,
            call=7,
        ),
    }
    for profile, settings in profiles.items():
        for mode, best in [("capable", False), ("any", False), ("capable", True)]:
            q = Scenario(mode=mode, include_unverified=best, settings=settings)
            before = engine.evaluate(q)[2]
            check(not np.isnan(before).any(), "NaN in baseline")
            ranked = engine.recommend(q)
            for key, options, group in (
                ("added_bases", engine.candidates, "ambulances"),
                ("upgraded_hospitals", engine.upgrades, "upgrades"),
            ):
                scores = []
                for uid in sorted(options):
                    after = engine.evaluate(q.model_copy(update={key: [uid]}))[2]
                    check(not np.isnan(after).any(), "NaN in scenario")
                    worse = int(np.sum(after > before))
                    check(worse == 0, f"{uid} increased a time")
                    new_km = float(
                        engine.km[
                            (before > settings.limit) & (after <= settings.limit)
                        ].sum()
                    )
                    finite = np.isfinite(before)
                    saved = float((before[finite] - after[finite]).sum())
                    scores.append((uid, new_km, saved))
                    rows.append(
                        dict(
                            profile=profile,
                            mode=mode,
                            include_unverified=best,
                            change=key,
                            site_id=uid,
                            checked=len(before),
                            worse=worse,
                            improved=int(np.sum(after < before)),
                            newly_within_km=new_km,
                            minutes_saved=saved,
                        )
                    )
                # Any-hospital and best-case modes already include every recorded destination here.
                if group == "upgrades" and (
                    mode == "any"
                    or best
                    and all(
                        "no"
                        not in [
                            h[k] for k in ("emergency_24x7", "ct_scan", "neurosurgeon")
                        ]
                        for h in engine.hospitals
                    )
                ):
                    check(
                        not ranked[group]
                        and all(km == 0 and minutes == 0 for _, km, minutes in scores),
                        "Redundant upgrade",
                    )
                else:
                    expected = sorted(scores, key=lambda x: (-x[1], -x[2], x[0]))[:5]
                    check(
                        expected
                        == [
                            (r["id"], r["newly_within_km"], r["minutes_saved"])
                            for r in ranked[group]
                        ],
                        "Recommendation replay mismatch",
                    )
    export("interventions.csv", rows)
    return dict(
        scenarios=len(rows),
        point_checks=sum(r["checked"] for r in rows),
        increases=sum(r["worse"] for r in rows),
    )


def main():
    engine = Engine.load()
    report = {**drives(engine), **unknowns(engine), **interventions(engine)}
    text = json.dumps(report, indent=2)
    (HERE / "summary.json").write_text(text + "\n", encoding="utf8")
    print(text)


if __name__ == "__main__":
    main()
