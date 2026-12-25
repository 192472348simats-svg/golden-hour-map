"""Minute matrices. Preserve the fastest parallel edge for each speed profile."""

from functools import lru_cache
from threading import Lock

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

CLASSES = ("trunk", "primary", "secondary", "tertiary", "other")
DEFAULT = (50, 40, 35, 30, 20)


def destinations(bases, hospitals):
    # Stable hospital prefix keeps intervention rows aligned. CHCs are any-only.
    return hospitals + [base for base in bases if not base["candidate"]]


def matrices(network, bases, hospitals, speeds=DEFAULT):
    u, v = network["u"], network["v"]
    n = int(network["size"])
    weight = network["meters"] * 0.06 / np.asarray(speeds)[network["kind"]]
    order = np.lexsort((weight, v, u))
    start = np.r_[True, (np.diff(u[order]) != 0) | (np.diff(v[order]) != 0)]
    idx = order[start]
    graph = csr_matrix((weight[idx], (u[idx], v[idx])), shape=(n, n))

    def travel(g, rows):
        result = np.empty((len(rows), len(network["points"])), dtype=np.float64)
        for i, row in enumerate(rows):
            result[i] = dijkstra(g, directed=True, indices=row["node"])[
                network["points"]
            ]
        return result

    return travel(graph, bases), travel(graph.T.tocsr(), destinations(bases, hospitals))


class Profiles:
    def __init__(self, folder, facilities):
        self.folder = folder
        self.facilities = facilities
        self.lock = Lock()
        self.cached = lru_cache(maxsize=3)(self.compute)

    def compute(self, speeds):
        if speeds == DEFAULT:
            return tuple(
                np.load(self.folder / name, mmap_mode="r")
                for name in ("T_amb.npy", "T_hosp.npy")
            )
        with np.load(self.folder / "network.npz") as store:
            network = dict(store)
        return matrices(
            network, self.facilities["bases"], self.facilities["hospitals"], speeds
        )

    def __call__(self, speeds):
        with self.lock:
            return self.cached(tuple(speeds))
