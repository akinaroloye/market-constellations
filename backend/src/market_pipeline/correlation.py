"""Correlation estimation — sample Pearson and Ledoit-Wolf shrinkage.

With ~120 assets and 90 observations the sample correlation matrix is
mostly estimation noise (N > T means it is not even full rank). The
Ledoit-Wolf estimator shrinks the sample covariance toward a structured
target with an analytically optimal intensity alpha:

    Sigma_hat = (1 - alpha) * S + alpha * F

The shrunk covariance is then normalized to a correlation matrix. Alpha
is reported in every snapshot — it is the receipt that the estimation
problem was taken seriously, and a diagnostic in its own right (alpha
near 1 means the data carried almost no signal).
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.covariance import LedoitWolf


@dataclass
class CorrelationSummary:
    """Diagnostic output for an estimated correlation matrix."""

    method: str
    n_assets: int
    n_observations: int
    shrinkage_alpha: float | None  # None for the sample estimator
    mean_pairwise: float
    median_pairwise: float
    min_pairwise: float
    max_pairwise: float

    def describe(self) -> str:
        alpha = (
            f"alpha={self.shrinkage_alpha:.4f}"
            if self.shrinkage_alpha is not None
            else "no shrinkage"
        )
        return (
            f"correlation[{self.method}]: {self.n_assets} assets x "
            f"{self.n_observations} obs ({alpha}) | pairwise mean "
            f"{self.mean_pairwise:+.3f}, median {self.median_pairwise:+.3f}, "
            f"range [{self.min_pairwise:+.3f}, {self.max_pairwise:+.3f}]"
        )


def _offdiagonal(matrix: np.ndarray) -> np.ndarray:
    mask = ~np.eye(matrix.shape[0], dtype=bool)
    return matrix[mask]


def _summarize(matrix: pd.DataFrame, method: str, n_obs: int, alpha: float | None):
    values = _offdiagonal(matrix.to_numpy())
    return CorrelationSummary(
        method=method,
        n_assets=matrix.shape[0],
        n_observations=n_obs,
        shrinkage_alpha=alpha,
        mean_pairwise=float(values.mean()),
        median_pairwise=float(np.median(values)),
        min_pairwise=float(values.min()),
        max_pairwise=float(values.max()),
    )


def _validate_input(returns: pd.DataFrame) -> None:
    if returns.isna().any().any():
        raise ValueError("returns panel contains NaNs")
    if returns.shape[0] < 3:
        raise ValueError(f"need at least 3 observations, got {returns.shape[0]}")
    if returns.shape[1] < 2:
        raise ValueError(f"need at least 2 assets, got {returns.shape[1]}")
    constant = returns.std() == 0
    if constant.any():
        bad = list(returns.columns[constant])
        raise ValueError(
            f"zero-variance tickers (correlation undefined): {bad}. "
            "These should have been excluded upstream."
        )


def _enforce_correlation_properties(matrix: np.ndarray) -> np.ndarray:
    """Clamp floating-point drift; the math guarantees the rest."""
    matrix = np.clip(matrix, -1.0, 1.0)
    np.fill_diagonal(matrix, 1.0)
    return (matrix + matrix.T) / 2.0


def sample_correlation(
    returns: pd.DataFrame,
) -> tuple[pd.DataFrame, CorrelationSummary]:
    """Plain Pearson correlation — baseline and comparison estimator."""
    _validate_input(returns)
    matrix = _enforce_correlation_properties(np.corrcoef(returns.to_numpy(), rowvar=False))
    frame = pd.DataFrame(matrix, index=returns.columns, columns=returns.columns)
    return frame, _summarize(frame, "sample", len(returns), None)


def ledoit_wolf_correlation(
    returns: pd.DataFrame,
) -> tuple[pd.DataFrame, CorrelationSummary]:
    """Ledoit-Wolf shrunk correlation — the production estimator."""
    _validate_input(returns)

    estimator = LedoitWolf().fit(returns.to_numpy())
    covariance = estimator.covariance_
    std = np.sqrt(np.diag(covariance))
    matrix = covariance / np.outer(std, std)
    matrix = _enforce_correlation_properties(matrix)

    frame = pd.DataFrame(matrix, index=returns.columns, columns=returns.columns)
    return frame, _summarize(frame, "ledoit-wolf", len(returns), float(estimator.shrinkage_))
