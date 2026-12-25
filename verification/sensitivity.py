"""Reproduce the two speed profiles and three destination assumptions."""

import csv
from pathlib import Path

from backend.app.engine import Engine, Scenario, Settings
from backend.app.routing import CLASSES, DEFAULT

FASTER = (65, 55, 45, 40, 30)


def main():
    engine = Engine.load()
    rows = []
    for speeds in (DEFAULT, FASTER):
        settings = Settings(**dict(zip(CLASSES, speeds, strict=True)))
        for mode, optimistic in (("any", False), ("capable", False), ("capable", True)):
            query = Scenario(
                mode=mode, include_unverified=optimistic, settings=settings
            )
            totals = engine.coverage(query)["km_by_class"]
            assert abs(sum(totals.values()) - engine.km.sum()) < 1e-6
            options = engine.recommend(query)
            row = dict(zip(CLASSES, speeds, strict=True))
            row.update(mode=mode, unknown_present=optimistic, **totals)
            for group in ("ambulances", "upgrades"):
                ranked = options[group]
                row[group] = ranked[0]["name"] if ranked else ""
                row[group + "_gain"] = ranked[0]["newly_within_km"] if ranked else None
            rows.append(row)
            print(
                speeds,
                mode,
                optimistic,
                round(totals["beyond"], 2),
                "beyond in carriageway km",
                row["ambulances"],
                row["upgrades"],
            )
        any_km, strict, best = [r["beyond"] for r in rows[-3:]]
        assert any_km <= best <= strict
        print(f"Difference vs any: {best - any_km:.2f} to {strict - any_km:.2f}")
    with Path(__file__).with_suffix(".csv").open("w", newline="", encoding="utf8") as f:
        out = csv.DictWriter(f, fieldnames=rows[0])
        out.writeheader()
        out.writerows(rows)


if __name__ == "__main__":
    main()
