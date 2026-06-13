"""Mantegna distance — the bridge from statistics to geometry.

    d_ij = sqrt(2 * (1 - rho_ij))

Mantegna (1999) showed this transform of correlation satisfies the
axioms of a metric, which is what licenses embedding the market into
Euclidean space: perfectly correlated assets sit at distance 0,
uncorrelated assets at sqrt(2), perfectly anti-correlated at 2.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def mantegna_distance(correlation: pd.DataFrame) -> pd.DataFrame:
    """Correlation matrix -> Mantegna distance matrix.

    Input must be a valid correlation matrix (symmetric, unit diagonal,
    entries in [-1, 1]); violations raise rather than propagate silently.
    """
    matrix = correlation.to_numpy()

    if matrix.shape[0] != matrix.shape[1]:
        raise ValueError(f"correlation matrix must be square, got {matrix.shape}")
    if not np.allclose(np.diag(matrix), 1.0):
        raise ValueError("correlation matrix diagonal must be 1")
    if not np.allclose(matrix, matrix.T):
        raise ValueError("correlation matrix must be symmetric")
    if matrix.min() < -1.0 - 1e-12 or matrix.max() > 1.0 + 1e-12:
        raise ValueError(
            f"correlation entries outside [-1, 1]: range "
            f"[{matrix.min():.6f}, {matrix.max():.6f}]"
        )

    # Clip the tiny float drift inside the sqrt; exact zeros on the diagonal.
    distance = np.sqrt(np.maximum(2.0 * (1.0 - matrix), 0.0))
    np.fill_diagonal(distance, 0.0)

    return pd.DataFrame(distance, index=correlation.index, columns=correlation.columns)
