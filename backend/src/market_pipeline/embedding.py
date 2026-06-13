"""3D embedding via SMACOF stress majorization + canonical orientation.

The full Mantegna distance matrix (not just a spanning subgraph) is
embedded into 3D so the layout preserves global structure. SMACOF
solutions are arbitrary up to rotation, reflection, and translation, so
a canonical orientation step makes the output fully deterministic:

  1. center at the origin
  2. rotate onto the embedding's own principal axes
  3. fix reflection signs deterministically
  4. scale to a fixed RMS radius (frontend world units)

Kruskal stress-1 is reported with every embedding — an embedding that
will not disclose its own distortion is a visual shortcut.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy.spatial.distance import pdist
from sklearn.manifold import smacof


@dataclass
class EmbeddingDiagnostics:
    """Diagnostic output for one embedding run."""

    n_points: int
    dimensions: int
    stress_1: float  # Kruskal stress-1: 0 perfect, <0.15 acceptable, >0.25 poor
    n_iterations: int
    rms_radius: float

    def describe(self) -> str:
        if self.stress_1 < 0.15:
            quality = "good"
        elif self.stress_1 < 0.25:
            quality = "acceptable"
        else:
            quality = "POOR — distances are substantially distorted"
        return (
            f"embedding: {self.n_points} points -> {self.dimensions}D | "
            f"stress-1 {self.stress_1:.4f} ({quality}) | "
            f"{self.n_iterations} iterations | rms radius {self.rms_radius:.1f}"
        )


def kruskal_stress_1(distances: np.ndarray, positions: np.ndarray) -> float:
    """Kruskal stress-1 between target distances and embedded distances."""
    embedded = pdist(positions)
    target = distances[np.triu_indices(distances.shape[0], k=1)]
    return float(np.sqrt(np.sum((target - embedded) ** 2) / np.sum(target**2)))


def canonical_orientation(positions: np.ndarray, target_rms_radius: float) -> np.ndarray:
    """Remove SMACOF's rotational/reflective ambiguity deterministically."""
    centered = positions - positions.mean(axis=0)

    # Principal axes via SVD; columns of vt.T are the new basis.
    _, _, vt = np.linalg.svd(centered, full_matrices=False)
    rotated = centered @ vt.T

    # Reflection ambiguity: orient each axis so its largest-|coordinate|
    # point is positive. Deterministic for any fixed input ordering.
    for axis in range(rotated.shape[1]):
        extreme = np.argmax(np.abs(rotated[:, axis]))
        if rotated[extreme, axis] < 0:
            rotated[:, axis] = -rotated[:, axis]

    rms = float(np.sqrt(np.mean(np.sum(rotated**2, axis=1))))
    if rms == 0.0:
        raise ValueError("degenerate embedding: all points coincide")

    return rotated * (target_rms_radius / rms)


def embed_distances(
    distance: pd.DataFrame,
    dimensions: int = 3,
    seed: int = 42,
    n_init: int = 8,
    target_rms_radius: float = 40.0,
) -> tuple[pd.DataFrame, EmbeddingDiagnostics]:
    """Distance matrix -> canonically oriented positions (tickers x xyz).

    Runs SMACOF n_init times from seeded random starts and keeps the
    lowest-stress solution. Fixed seed + fixed input = identical output.
    """
    matrix = distance.to_numpy()
    if matrix.shape[0] < dimensions + 1:
        raise ValueError(
            f"need at least {dimensions + 1} points for a {dimensions}D embedding, "
            f"got {matrix.shape[0]}"
        )

    positions, _, n_iter = smacof(
        matrix,
        metric=True,
        n_components=dimensions,
        init=None,
        n_init=n_init,
        random_state=seed,
        normalized_stress=False,
        return_n_iter=True,
    )

    oriented = canonical_orientation(positions, target_rms_radius)

    diagnostics = EmbeddingDiagnostics(
        n_points=matrix.shape[0],
        dimensions=dimensions,
        # Stress is scale-invariant in stress-1 form only if recomputed
        # against the oriented (rescaled) layout's own scale; report it
        # on the raw SMACOF solution, which is the fit that was optimized.
        stress_1=kruskal_stress_1(matrix, positions),
        n_iterations=int(n_iter),
        rms_radius=target_rms_radius,
    )

    frame = pd.DataFrame(oriented, index=distance.index, columns=["x", "y", "z"])
    return frame, diagnostics
