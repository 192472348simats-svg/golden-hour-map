import asyncio
import json

import numpy as np
import pytest
from httpx import ASGITransport, AsyncClient
from shapely.geometry import LineString, box

from backend.app.engine import Engine, Scenario, Settings, categories, status
from backend.app.main import app
from backend.app.routing import matrices
from pipeline.sampling import directed_edges, fragments, sample_intervals, score


def tiny():
    # At 60 km/h a kilometre takes one minute.
    # 0 (base) --10--> 1 (crash) --35--> 2 (capable hospital).
    # 3 (candidate) --4--> 1 --5--> 4 (unknown hospital).
    # The reverse hospital-to-crash arc costs 1. Point 5 is isolated.
    edges = [
        (0, 1, 10000, 0),
        (1, 2, 35000, 0),
        (2, 1, 1000, 0),
        (3, 1, 4000, 0),
        (1, 4, 5000, 0),
        (0, 1, 12000, 0),
    ]
    u, v, m, k = map(np.array, zip(*edges))
    network = {
        "u": u,
        "v": v,
        "meters": m,
        "kind": k,
        "size": 6,
        "points": np.array([1, 5]),
    }
    bases = [
        {"id": "b", "node": 0, "candidate": False},
        {"id": "c", "node": 3, "candidate": True, "name": "c", "flagged": False},
    ]
    hospitals = [
        {
            "id": name,
            "name": name,
            "node": node,
            "emergency_24x7": "yes",
            "ct_scan": "yes",
            "neurosurgeon": value,
            "flagged": False,
        }
        for name, node, value in (("a", 2, "yes"), ("u", 4, "unknown"))
    ]
    points = [
        {
            "id": i,
            "geometry": {"coordinates": [i, 0]},
            "properties": {
                "km": km,
                "path": [],
                "ref": "",
                "highway": "trunk",
                "osmid": i,
            },
        }
        for i, km in enumerate([0.5, 0.2])
    ]
    return Engine(
        {"bases": bases, "hospitals": hospitals},
        points,
        lambda speeds: matrices(network, bases, hospitals, speeds),
    )


def scenario(**kwargs):
    cut = kwargs.pop("cut", 0)
    return Scenario(settings=Settings(trunk=60, cut=cut), **kwargs)


def test_direction_parallel_edges_and_unreachable():
    e = tiny()
    a, h, t, *_ = e.evaluate(scenario())
    assert (a[0], h[0], t[0]) == (10, 35, 65)
    assert np.isinf(t[1])
    report = e.coverage(scenario())
    assert report["km_by_class"] == {
        "reachable": 0,
        "tight": 0,
        "beyond": 0.5,
        "no_route": 0.2,
    }
    assert report["features"][1]["properties"]["total"] is None
    props = report["features"][0]["properties"]
    assert props["base_id"] == "b" and props["hospital_id"] == "a"
    assert report["features"][1]["properties"]["hospital_id"] is None
    altered = e.coverage(scenario(added_bases=["c"], upgraded_hospitals=["u"]))
    props = altered["features"][0]["properties"]
    assert props["base_id"] == "c" and props["hospital_id"] == "u"
    json.dumps(report, allow_nan=False)


def test_modes_and_fixed_time():
    e = tiny()
    for query in [
        scenario(mode="any"),
        scenario(include_unverified=True),
        scenario(upgraded_hospitals=["u"]),
    ]:
        assert e.evaluate(query)[2][0] == 35
    assert e.evaluate(scenario(added_bases=["c"]))[2][0] == 59
    assert e.evaluate(scenario(cut=25))[2][0] == 80
    assert (
        status({"emergency_24x7": "yes", "ct_scan": "no", "neurosurgeon": "unknown"})
        == "not_capable"
    )


def test_recommendations():
    e = tiny()
    r = e.recommend(scenario())
    assert r["ambulances"][0]["minutes_saved"] == 6
    assert r["upgrades"][0]["minutes_saved"] == 30
    assert r["upgrades"][0]["newly_within_km"] == 0.5
    assert r["ambulances"][0]["newly_within_km"] == 0.5
    assert e.recommend(scenario(mode="any"))["upgrades"] == []


def test_classes():
    assert categories(np.array([44.99, 45, 60, 60.01, np.inf]), 60).tolist() == [
        0,
        1,
        1,
        2,
        3,
    ]


def test_clipping_and_spacing():
    district = box(0, -10, 1100, 10)
    samples = list(sample_intervals(LineString([(-50, 0), (1200, 0)]), district))
    assert [m for m, _ in samples] == pytest.approx([300, 800, 1100])
    assert [s.length for _, s in samples] == pytest.approx([500, 500, 100])
    assert list(fragments([1, 2, 3, 4, 5], {1, 2, 4, 5})) == [[1, 2], [4, 5]]
    assert list(directed_edges([(0, 7), (40, 9)], -1, 0)) == [(9, 7, 40, 0)]
    assert (
        score("trunk", "") and score("secondary", "SH-10") and score("road", "NH 143")
    )
    assert not score("residential", "ASH")


def test_local_data_and_all_interventions():
    e = Engine.load()
    initial = e.evaluate(Scenario())[2]
    for key, ids in (("added_bases", e.candidates), ("upgraded_hospitals", e.upgrades)):
        for item in ids:
            assert np.all(e.evaluate(Scenario(**{key: [item]}))[2] <= initial)
    assert np.all(e.evaluate(Scenario(mode="any"))[2] <= initial)
    assert np.all(
        e.evaluate(Scenario(settings=Settings(trunk=35)))[2] >= initial - 1e-8
    )


def test_endpoints():
    asyncio.run(check_api())


async def check_api():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        meta = (await client.get("/api/meta")).json()
        sites = (await client.get("/api/facilities")).json()
        assert len(sites["hospitals"]) == sum(meta["hospital_counts"].values())
        assert all(
            s["flagged"] == (s["snap_m"] > 500)
            for s in sites["bases"] + sites["hospitals"]
        )
        response = (await client.post("/api/coverage", json={"mode": "capable"})).json()
        assert len(response["features"]) == meta["points"]
        assert sum(response["km_by_class"].values()) == pytest.approx(
            meta["sampled_km"]
        )
        options = (await client.post("/api/recommend", json={})).json()
        for kind in ("ambulances", "upgrades"):
            assert len(options[kind]) == 5
            scores = [(x["newly_within_km"], x["minutes_saved"]) for x in options[kind]]
            assert scores == sorted(scores, reverse=True)
        for bad in (
            {"added_bases": ["missing"]},
            {"settings": {"cut": 41}},
            {"settings": {"trunk": 0}},
            {"mode": "unknown"},
        ):
            assert (await client.post("/api/coverage", json=bad)).status_code == 422


def test_chcs_only_in_any_mode():
    e = Engine.load()
    chcs = {b["id"] for b in e.bases if not b["candidate"]}
    assert len(chcs) == 17
    hospital_ids = {h["id"] for h in e.hospitals}
    assert chcs.isdisjoint(hospital_ids | e.upgrades | e.candidates)
    assert sum(e.meta()["hospital_counts"].values()) == len(hospital_ids)
    for settings in (
        Settings(),
        Settings(trunk=65, primary=55, secondary=45, tertiary=40, other=30),
    ):
        for mode, optimistic in [("any", False), ("capable", False), ("capable", True)]:
            q = Scenario(mode=mode, include_unverified=optimistic, settings=settings)
            indices = e.evaluate(q)[5]
            eligible = {e.destinations[i]["id"] for i in indices}
            assert eligible & chcs == (chcs if mode == "any" else set())
            assert eligible.isdisjoint(e.candidates)
            result = e.coverage(q)
            chosen = {p["properties"]["hospital_id"] for p in result["features"]}
            assert chosen <= eligible | {None}
            assert bool(chosen & chcs) == (mode == "any")
            if mode == "any" and settings == Settings():
                assert result["km_by_class"]["beyond"] == pytest.approx(
                    287.73, abs=0.005
                )
                # Isolate the CHC fix from the later medical-college correction.
                before_college = [
                    i
                    for i in indices
                    if e.destinations[i]["id"] != "h-osm-way-961351137"
                ]
                a, _, _, _, matrix, *_ = e.evaluate(q)
                old = (
                    a
                    + matrix[before_college].min(axis=0)
                    + settings.call
                    + settings.scene
                )
                assert e.km[old > settings.limit].sum() == pytest.approx(
                    299.04, abs=0.005
                )
            if mode == "capable" and not optimistic and settings == Settings():
                assert result["km_by_class"]["beyond"] == pytest.approx(
                    607.58, abs=0.005
                )
    with pytest.raises(ValueError):
        e.evaluate(Scenario(upgraded_hospitals=[next(iter(chcs))]))


def test_service_evidence_and_college():
    import csv
    from backend.app.engine import DATA, FIELDS

    engine = Engine.load()
    with (DATA.parent / "service_review.csv").open(encoding="utf8") as file:
        review = {(r["id"], r["field"]): r for r in csv.DictReader(file)}
    assert len(review) == 13
    for h in engine.hospitals:
        assert h["checked_by"] == "AI desk review, not confirmed by phone"
        for field, source in zip(
            FIELDS, ("emergency_source", "ct_source", "neuro_source"), strict=True
        ):
            row = review.pop((h["id"], field), None)
            if row:
                assert row["evidence"].strip() and h[source] == row["source"]
                assert row["decision"] == h[field]
            else:
                assert h[field] == "unknown"
    assert not review
    (college,) = [h for h in engine.hospitals if h["id"] == "h-osm-way-961351137"]
    assert college["source"].endswith("/way/961351137")
    assert all(college[k] == "unknown" for k in FIELDS)
    assert 22.09366 < college["lat"] < 22.09591 and 84.03476 < college["lon"] < 84.03710
