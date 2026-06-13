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

import numpy as np
import pandas as pd
from scipy.sparse.csgraph import connected_components, minimum_spanning_tree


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
