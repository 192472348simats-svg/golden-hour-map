"""Split ways for routing and measure district-only samples in UTM 45N."""

import itertools
import re
from math import ceil

from shapely.geometry import LineString
from shapely.ops import substring

CLASSES = ("trunk", "primary", "secondary", "tertiary", "other")


def score(road, ref):
    return road in ("trunk", "primary") or bool(
        re.search(r"(?<![A-Z])(?:NH|SH)(?=[\s\d/-]|$)", ref, re.IGNORECASE)
    )


def speed_class(road):
    root = road.removesuffix("_link")
    return CLASSES.index(root) if root in CLASSES else 4


def fragments(ids, inside):
    """Keep separate runs so a way leaving the buffer never shortcuts back in."""
    run = []
    for node in ids:
        if node in inside:
            run.append(node)
        else:
            if len(run) > 1:
                yield run
            run = []
    if len(run) > 1:
        yield run


def sample_intervals(line, polygon):
    """Measure along the original path, including loops and boundary re-entries."""
    if polygon.covers(line):
        intervals = [(0, line.length)]
    elif polygon.disjoint(line):
        return
    else:
        intervals = []
        start = 0
        for a, b in zip(line.coords, list(line.coords)[1:]):
            segment = LineString([a, b])
            for piece in getattr(
                (cut := segment.intersection(polygon)), "geoms", [cut]
            ):
                if piece.length <= 0:
                    continue
                from shapely.geometry import Point

                lo, hi = sorted(
                    segment.project(Point(p))
                    for p in (piece.coords[0], piece.coords[-1])
                )
                intervals.append((lo + start, hi + start))
            start += segment.length
        merged = []
        for a, b in sorted(intervals):
            if merged and a <= merged[-1][1] + 1e-6:
                merged[-1] = (merged[-1][0], max(b, merged[-1][1]))
            else:
                merged.append((a, b))
        intervals = merged
    for a, b in intervals:
        for i in range(ceil((b - a) / 500)):
            lo = a + i * 500
            hi = min(b, lo + 500)
            if hi - lo > 1e-6:
                yield (lo + hi) / 2, substring(line, lo, hi)


def directed_edges(stops, direction, kind):
    ordered = sorted(stops)
    for (a, u), (b, v) in itertools.pairwise(ordered):
        if u == v:
            continue
        if direction >= 0:
            yield u, v, b - a, kind
        if direction <= 0:
            yield v, u, b - a, kind
