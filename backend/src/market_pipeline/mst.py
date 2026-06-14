"""Minimum spanning tree — the constellation skeleton.

Per Mantegna (1999), the MST of the correlation-distance matrix is the
strongest sub-graph connecting every asset: exactly N-1 edges, each the
shortest link that keeps the market connected. It empirically recovers
sector structure without being told sectors exist.

This stage runs on the TRUE Mantegna distance matrix in the backend.
The frontend renders the resulting edge list verbatim — it never
recomputes structure from the (lossy, stress-0.27) 3D embedding.

RNG-free and deterministic: same distance matrix => same edges.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np
import pandas as pd
from scipy.sparse.csgraph import connected_components, minimum_spanning_tree

# Per-node structural role within the MST.
NodeRole = Literal["hub", "bridge", "peripheral", "normal"]

# A node with this many MST links or more is a structural hub.
HUB_MIN_DEGREE = 5
# Bridge nodes are incident to the weakest links holding the tree
# together — edges in the top decile by length (lowest correlation).
BRIDGE_TOP_FRACTION = 0.10


@dataclass
class MSTEdge:
    """One constellation edge. `weight` is the Mantegna distance d = √(2(1−ρ));
    smaller means more correlated. Endpoints are sorted so a < b."""

    a: str
    b: str
    weight: float


@dataclass
class MSTDiagnostics:
    """Diagnostic output for the extracted tree."""

    n_nodes: int
    n_edges: int
    total_weight: float
    longest_edge: tuple[str, str, float]   # weakest link — the structural bridge
    shortest_edge: tuple[str, str, float]  # tightest pair
    hub_ticker: str                        # highest MST degree (most central)
    hub_degree: int

    def describe(self) -> str:
        la, lb, lw = self.longest_edge
        sa, sb, sw = self.shortest_edge
        return (
            f"mst: {self.n_edges} edges over {self.n_nodes} nodes | "
            f"total length {self.total_weight:.2f} | "
            f"hub {self.hub_ticker} (degree {self.hub_degree}) | "
            f"tightest {sa}-{sb} ({sw:.3f}), bridge {la}-{lb} ({lw:.3f})"
        )


def extract_mst(distance: pd.DataFrame) -> tuple[list[MSTEdge], MSTDiagnostics]:
    """Distance matrix -> (canonical edge list, diagnostics).

    The distance matrix must be symmetric with a zero diagonal and
    strictly positive off-diagonal entries (distinct assets are never
    perfectly correlated). A disconnected result raises rather than
    silently returning a forest.
    """
    tickers = list(distance.index)
    n = len(tickers)
    if n < 2:
        raise ValueError(f"need at least 2 nodes for an MST, got {n}")

    matrix = distance.to_numpy()
    if not np.allclose(matrix, matrix.T):
        raise ValueError("distance matrix must be symmetric")

    off_diagonal = matrix[~np.eye(n, dtype=bool)]
    if off_diagonal.min() <= 0:
        raise ValueError(
            "distance matrix has a non-positive off-diagonal entry; "
            "two distinct assets cannot be perfectly correlated"
        )

    # scipy treats 0 as "no edge" — the zero diagonal is correctly read
    # as the absence of self-loops; all real links are positive.
    tree = minimum_spanning_tree(matrix)

    n_components, _ = connected_components(tree, directed=False)
    if n_components != 1:
        raise ValueError(
            f"MST is disconnected ({n_components} components); "
            "the distance matrix does not describe a single connected market"
        )

    coo = tree.tocoo()
    edges: list[MSTEdge] = []
    degree: dict[str, int] = {t: 0 for t in tickers}
    for i, j, w in zip(coo.row, coo.col, coo.data, strict=True):
        a, b = sorted((tickers[i], tickers[j]))
        edges.append(MSTEdge(a=a, b=b, weight=float(w)))
        degree[a] += 1
        degree[b] += 1

    # Canonical order makes the serialized artifact deterministic.
    edges.sort(key=lambda e: (e.a, e.b))

    longest = max(edges, key=lambda e: e.weight)
    shortest = min(edges, key=lambda e: e.weight)
    hub = max(degree, key=lambda t: (degree[t], t))

    diagnostics = MSTDiagnostics(
        n_nodes=n,
        n_edges=len(edges),
        total_weight=float(sum(e.weight for e in edges)),
        longest_edge=(longest.a, longest.b, longest.weight),
        shortest_edge=(shortest.a, shortest.b, shortest.weight),
        hub_ticker=hub,
        hub_degree=degree[hub],
    )
    return edges, diagnostics


@dataclass
class NodeStructure:
    """A single node's role within the MST."""

    degree: int
    role: NodeRole


def classify_nodes(edges: list[MSTEdge], tickers: list[str]) -> dict[str, NodeStructure]:
    """Assign each ticker a structural role from the MST edge list.

    Precedence (a node gets the first label that applies):
      hub        — degree >= HUB_MIN_DEGREE (a connector)
      peripheral — degree == 1 (a leaf hanging off the tree)
      bridge     — incident to a top-decile-longest edge (a weak link
                   tenuously joining a cluster to the rest), degree 2..4
      normal     — everything else

    Pure and deterministic. Computed in the backend so "what is a hub /
    bridge" has one definition; the frontend only renders the result.
    """
    degree = dict.fromkeys(tickers, 0)
    for e in edges:
        degree[e.a] += 1
        degree[e.b] += 1

    # Bridge edges: the longest BRIDGE_TOP_FRACTION of edges by weight.
    n_bridge = max(1, round(len(edges) * BRIDGE_TOP_FRACTION))
    longest = sorted(edges, key=lambda e: e.weight, reverse=True)[:n_bridge]
    bridge_nodes = {t for e in longest for t in (e.a, e.b)}

    result: dict[str, NodeStructure] = {}
    for ticker in tickers:
        d = degree[ticker]
        if d >= HUB_MIN_DEGREE:
            role: NodeRole = "hub"
        elif d == 1:
            role = "peripheral"
        elif ticker in bridge_nodes:
            role = "bridge"
        else:
            role = "normal"
        result[ticker] = NodeStructure(degree=d, role=role)
    return result
