"""Stream overlapping Geofabrik regions, then trim to the metric district buffer."""

import json
from pathlib import Path

import osmium
import shapely
import shapely.geometry
from pyproj import Transformer

RAW = Path(__file__).resolve().parents[1] / "data/raw"
project = Transformer.from_crs(4326, 32645, always_xy=True).transform
inverse = Transformer.from_crs(32645, 4326, always_xy=True).transform
allowed = {
    "motorway",
    "trunk",
    "primary",
    "secondary",
    "tertiary",
    "motorway_link",
    "trunk_link",
    "primary_link",
    "secondary_link",
    "tertiary_link",
    "unclassified",
    "residential",
    "living_street",
    "service",
    "road",
}


def extract(region, buffer):
    dest = RAW / f"{region}.jsonl"
    source = RAW / f"{region}.osm.pbf"
    left, bottom, right, top = shapely.transform(
        buffer, inverse, interleaved=False
    ).bounds
    reader = osmium.FileProcessor(str(source), osmium.osm.NODE | osmium.osm.WAY)
    reader.with_locations("sparse_mem_array")
    reader.with_filter(osmium.filter.KeyFilter("highway", "amenity"))
    stamp = reader.header.get("osmosis_replication_timestamp")
    print(region, stamp, flush=True)
    with dest.with_suffix(".tmp").open("w", encoding="utf8") as f:

        def write(row):
            f.write(json.dumps(row, separators=(",", ":")) + "\n")

        write(stamp)
        n = 0
        for obj in reader:
            tags = obj.tags
            if obj.is_node():
                if tags.get("amenity") == "police" and tags.get("name"):
                    x, y = obj.location.lon, obj.location.lat
                    if left < x < right and bottom < y < top:
                        write(
                            [
                                "police",
                                obj.id,
                                tags.get("name:en") or tags.get("name"),
                                x,
                                y,
                            ]
                        )
                continue
            road = tags.get("highway")
            if road not in allowed or len(obj.nodes) < 2:
                continue
            if tags.get("area") == "yes" or tags.get("service") in {
                "parking_aisle",
                "driveway",
                "private",
                "emergency_access",
            }:
                continue
            access = next(
                (
                    tags.get(k)
                    for k in ("motorcar", "motor_vehicle", "vehicle", "access")
                    if tags.get(k)
                ),
                None,
            )
            if access in {"no", "private", "agricultural", "forestry"}:
                continue
            first = obj.nodes[0]
            if not first.location.valid():
                continue
            if not (
                left - 0.25 < first.lon < right + 0.25
                and bottom - 0.25 < first.lat < top + 0.25
            ):
                continue
            nodes = [(p.ref, p.lon, p.lat) for p in obj.nodes if p.location.valid()]
            if len(nodes) != len(obj.nodes):
                continue
            oneway = tags.get("oneway")
            direction = (
                -1
                if oneway in ("-1", "reverse")
                else int(
                    oneway in ("yes", "true", "1")
                    or (
                        oneway is None
                        and (
                            tags.get("junction") in ("roundabout", "circular")
                            or road == "motorway"
                        )
                    )
                )
            )
            write(["road", obj.id, road, tags.get("ref", ""), direction, nodes])
            n += 1
    dest.with_suffix(".tmp").replace(dest)
    print(region, n, "bounding-box ways", flush=True)


def main():
    district = next(
        f["geometry"]
        for f in json.loads((RAW / "district.json").read_text(encoding="utf8"))[
            "features"
        ]
        if f["properties"]["NAME_2"] == "Sundargarh"
    )
    poly = shapely.transform(
        shapely.geometry.shape(district), project, interleaved=False
    )
    buffer = poly.buffer(50000, quad_segs=64)
    (RAW / "boundary.wkb").write_bytes(poly.wkb)
    for region in ("eastern", "central"):
        extract(region, buffer)


if __name__ == "__main__":
    main()
