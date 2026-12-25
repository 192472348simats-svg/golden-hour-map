"""Compute default times and bind the matrices to the exact facility and point order."""

import csv
import json
from pathlib import Path

import numpy as np

from backend.app.routing import DEFAULT, destinations, matrices

OUT = Path(__file__).resolve().parents[1] / "data/processed"


def main():
    f = json.loads((OUT / "facilities.json").read_text(encoding="utf8"))
    with (OUT / "flagged_sites.csv").open("w", encoding="utf8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["id", "name", "role", "snap_m", "lat", "lon"])
        for key in ("bases", "hospitals"):
            for site in f[key]:
                if site["flagged"]:
                    role = (
                        "hospital"
                        if key == "hospitals"
                        else "candidate"
                        if site["candidate"]
                        else "baseline"
                    )
                    writer.writerow(
                        [
                            site["id"],
                            site["name"],
                            role,
                            site["snap_m"],
                            site["lat"],
                            site["lon"],
                        ]
                    )
    with np.load(OUT / "network.npz") as archive:
        network = dict(archive)
    amb, hosp = matrices(network, f["bases"], f["hospitals"])
    for label, matrix in (("amb", amb), ("hosp", hosp)):
        print(label, matrix.shape, "unreachable pairs", np.isinf(matrix).sum())
        np.save(OUT / f"T_{label}.npy", matrix)
    manifest = dict(
        speeds=DEFAULT,
        destinations=[s["id"] for s in destinations(f["bases"], f["hospitals"])],
        points=amb.shape[1],
        osm_dates=f["osm_dates"],
        **{k: [s["id"] for s in f[k]] for k in ("bases", "hospitals")},
    )
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf8")


if __name__ == "__main__":
    main()
