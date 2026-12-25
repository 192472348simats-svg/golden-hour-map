"""Fetch only the ten preselected public road and facility coordinate pairs."""

import json
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

from backend.app.engine import Engine, Scenario

HERE = Path(__file__).resolve().parent
CACHE = HERE / "osrm"
SEED = 2027
LEGS = ["ambulance"] * 5 + ["any"] * 3 + ["capable"] * 2
SERVICE = "https://router.project-osrm.org/route/v1/driving/"


def selection(engine):
    draws = random.Random(SEED).sample(range(len(engine.points)), len(LEGS))
    by_mode = {
        m: engine.coverage(Scenario(mode=m))["features"] for m in ("any", "capable")
    }
    sites = {s["id"]: s for s in engine.bases + engine.hospitals}
    for i, (idx, leg) in enumerate(zip(draws, LEGS, strict=True), 1):
        pickup = leg == "ambulance"
        feature = by_mode["any" if pickup else leg][idx]
        p = feature["properties"]
        mid = p["midpoint"]
        site = sites[p["base_id" if pickup else "hospital_id"]]
        pin = [site["lon"], site["lat"]]
        start, end = (pin, mid) if pickup else (mid, pin)
        minutes = p["breakdown"][
            "ambulance_to_crash" if pickup else "crash_to_hospital"
        ]
        if minutes is None:
            raise ValueError(f"Unroutable draw {idx}, do not silently replace it")
        coords = ";".join(f"{x:.7f},{y:.7f}" for x, y in (start, end))
        yield dict(
            draw=i,
            point_id=feature["id"],
            road=p["ref"] or p["highway"],
            leg=leg,
            site_id=site["id"],
            site_name=site["name"],
            model_site_offset_m=site["snap_m"],
            model_min=minutes,
            url=SERVICE + coords + "?overview=false&generate_hints=false",
        )


def fetch():
    CACHE.mkdir(exist_ok=True)
    with requests.Session() as session:
        session.headers.update(
            {
                "User-Agent": "GoldenHourMap/0.5 Sundargarh planning project (10-route check)"
            }
        )
        for row in selection(Engine.load()):
            dest = CACHE / f"{row['draw']:02}.json"
            if dest.exists():
                if json.loads(dest.read_text(encoding="utf8"))["url"] != row["url"]:
                    raise ValueError(
                        "Saved endpoints changed. Review the saved routes first."
                    )
                continue
            time.sleep(1.5)
            print(row["draw"], row["url"], flush=True)
            res = session.get(row["url"], timeout=35)
            res.raise_for_status()
            payload = res.json()
            if payload.get("code") != "Ok" or not payload["routes"]:
                raise ValueError(payload.get("code"))
            record = dict(
                url=row["url"],
                checked_utc=datetime.now(timezone.utc).isoformat(),
                response=payload,
            )
            dest.write_text(
                json.dumps(record, indent=2, ensure_ascii=False) + "\n", encoding="utf8"
            )
            print("OSRM minutes", payload["routes"][0]["duration"] / 60, flush=True)


if __name__ == "__main__":
    fetch()
