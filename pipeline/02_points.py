"""Build a directed, distance-preserving contraction with sample midpoints as nodes."""

import csv
import json
from collections import Counter
from math import dist
from pathlib import Path

import networkx as nx
import numpy as np
import osmnx as ox
import shapely
from pyproj import Transformer
from shapely.geometry import LineString

from pipeline.sampling import (
    directed_edges,
    fragments,
    sample_intervals,
    score,
    speed_class,
)

DATA = Path(__file__).resolve().parents[1] / "data"
RAW = DATA / "raw"
OUT = DATA / "processed"
xy = Transformer.from_crs(4326, 32645, always_xy=True).transform
ll = Transformer.from_crs(32645, 4326, always_xy=True).transform


def facilities(poly, police):
    def read(name):
        with (DATA / "verified" / (name + ".csv")).open(encoding="utf-8-sig") as f:
            return [
                {**r, "lon": float(r["lon"]), "lat": float(r["lat"])}
                for r in csv.DictReader(f)
            ]

    hospitals = read("hospitals")
    sources = {site["id"]: site["source"] for site in read("locations")}
    for h in hospitals:
        h["source"] = sources[h["id"]]
    bases = read("ambulance_bases")
    for r in bases:
        r["candidate"] = False

    def add(code, name, x, y, source, date):
        if not shapely.contains_xy(poly, *xy(x, y)):
            return
        if any(dist(xy(x, y), xy(r["lon"], r["lat"])) < 50 for r in bases):
            return
        bases.append(
            {
                "id": code,
                "name": name,
                "lon": x,
                "lat": y,
                "source": source,
                "source_date": date,
                "candidate": True,
                "base_status": "assumed",
            }
        )

    for feature in json.loads((RAW / "nic.geojson").read_text(encoding="utf8"))[
        "features"
    ]:
        p = feature["properties"]
        if p["type"] not in ("CHC", "PHC") or not p["name"] or not feature["geometry"]:
            continue
        x, y = feature["geometry"]["coordinates"]
        if 83 < x < 86 and 21 < y < 23:
            add(
                f"{p['type']}-{p['source_id']}",
                p["type"] + " " + p["name"],
                x,
                y,
                bases[0]["source"],
                bases[0]["source_date"],
            )
    for node, (name, x, y, stamp) in police.items():
        add(
            f"police-{node}",
            name,
            x,
            y,
            f"https://www.openstreetmap.org/node/{node}",
            stamp[:10],
        )
    return hospitals, bases


def main():
    OUT.mkdir(exist_ok=True)
    poly = shapely.from_wkb((RAW / "boundary.wkb").read_bytes())
    buf = poly.buffer(50000, quad_segs=64)
    shapely.prepare(poly)
    shapely.prepare(buf)
    ways = {}
    police = {}
    stamps = {}
    coords = {}
    for region in ("eastern", "central"):
        with (RAW / f"{region}.jsonl").open(encoding="utf8") as f:
            stamps[region] = json.loads(next(f))
            for row in f:
                tag, num, *fields = json.loads(row)
                if tag == "police":
                    police[num] = (*fields, stamps[region])
                elif num not in ways:
                    road, ref, direction, nodes = fields
                    ways[num] = (road, ref, direction, [n for n, x, y in nodes])
                    for n, x, y in nodes:
                        coords[n] = (x, y)
    print("Read", len(ways), "ways and", len(coords), "nodes", flush=True)
    hospitals, bases = facilities(poly, police)
    x, y = xy(*np.asarray(list(coords.values())).T)
    keep = shapely.contains_xy(buf, x, y)
    positions = {n: (float(x[i]), float(y[i])) for i, n in enumerate(coords) if keep[i]}
    del coords, x, y, keep
    uses = Counter()
    runs = []
    for num, (road, ref, direction, nodes) in ways.items():
        for run in fragments(nodes, positions):
            uses.update(run)
            runs.append((num, road, ref, direction, run))
    del ways
    # Snap to original vertices before removing degree-two shape nodes.
    G = nx.MultiDiGraph(crs="EPSG:32645")
    G.add_nodes_from((n, {"x": positions[n][0], "y": positions[n][1]}) for n in uses)
    sites = hospitals + bases
    nearest, offsets = ox.distance.nearest_nodes(
        G, *np.array([xy(s["lon"], s["lat"]) for s in sites]).T, return_dist=True
    )
    del G
    index = {}

    def number(n):
        return index.setdefault(n, len(index))

    for site, node, offset in zip(sites, nearest, offsets):
        site.update(
            node=number(int(node)),
            snap_m=round(float(offset), 2),
            flagged=bool(offset > 500),
        )
    print(len(runs), "runs;", len(sites), "snapped locations", flush=True)
    features = []
    point_nodes = []
    edges = []
    for way, road, ref, direction, run in runs:
        coord = [positions[n] for n in run]
        stops = [(0, number(run[0]))]
        length = 0
        for i in range(1, len(run)):
            length += dist(coord[i - 1], coord[i])
            n = run[i]
            if i == len(run) - 1 or uses[n] > 1 or n in index:
                stops.append((length, number(n)))
        if score(road, ref) and length > 0:
            line = LineString(coord)
            for at, segment in sample_intervals(line, poly):
                pid = len(features)
                node = number(-1 - pid)
                stops.append((at, node))
                point_nodes.append(node)
                p = line.interpolate(at)
                shape = [[round(v, 7) for v in ll(a, b)] for a, b in segment.coords]
                features.append(
                    {
                        "type": "Feature",
                        "id": pid,
                        "geometry": {"type": "Point", "coordinates": ll(p.x, p.y)},
                        "properties": {
                            "osmid": way,
                            "oneway": bool(direction),
                            "ref": ref,
                            "highway": road,
                            "km": segment.length / 1000,
                            "path": shape,
                        },
                    }
                )
        edges.extend(directed_edges(stops, direction, speed_class(road)))
    assert features and edges
    u, v, m, k = zip(*edges)
    np.savez_compressed(
        OUT / "network.npz",
        u=np.int32(u),
        v=np.int32(v),
        meters=np.float64(m),
        kind=np.int8(k),
        points=np.int32(point_nodes),
        size=len(index),
    )
    (OUT / "points.geojson").write_text(
        json.dumps(
            {"type": "FeatureCollection", "features": features}, separators=(",", ":")
        ),
        encoding="utf8",
    )
    (OUT / "facilities.json").write_text(
        json.dumps(
            {"bases": bases, "hospitals": hospitals, "osm_dates": stamps}, indent=2
        ),
        encoding="utf8",
    )
    print(len(features), "samples;", len(index), "nodes;", len(edges), "directed edges")


if __name__ == "__main__":
    main()
