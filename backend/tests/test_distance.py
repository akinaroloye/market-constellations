"""Mantegna distance — boundary values, metric properties, validation."""

import numpy as np
import pandas as pd
import pytest

from market_pipeline.correlation import ledoit_wolf_correlation
from market_pipeline.distance import mantegna_distance


def _corr(matrix: list[list[float]], labels: list[str]) -> pd.DataFrame:
    return pd.DataFrame(matrix, index=labels, columns=labels)


class TestBoundaryValues:
    def test_perfect_correlation_gives_zero_distance(self):
        corr = _corr([[1.0, 1.0], [1.0, 1.0]], ["A", "B"])
        assert mantegna_distance(corr).loc["A", "B"] == pytest.approx(0.0)

    def test_zero_correlation_gives_sqrt_two(self):
        corr = _corr([[1.0, 0.0], [0.0, 1.0]], ["A", "B"])
        assert mantegna_distance(corr).loc["A", "B"] == pytest.approx(np.sqrt(2))

    def test_perfect_anticorrelation_gives_two(self):
        corr = _corr([[1.0, -1.0], [-1.0, 1.0]], ["A", "B"])
        assert mantegna_distance(corr).loc["A", "B"] == pytest.approx(2.0)

    def test_diagonal_exactly_zero(self):
        corr = _corr([[1.0, 0.5], [0.5, 1.0]], ["A", "B"])
        distance = mantegna_distance(corr)
        assert distance.loc["A", "A"] == 0.0
        assert distance.loc["B", "B"] == 0.0


class TestMetricProperties:
    def test_monotone_decreasing_in_correlation(self):
        rhos = [-0.9, -0.5, 0.0, 0.3, 0.6, 0.95]
        distances = []
        for rho in rhos:
            corr = _corr([[1.0, rho], [rho, 1.0]], ["A", "B"])
            distances.append(mantegna_distance(corr).loc["A", "B"])
        assert distances == sorted(distances, reverse=True)

    def test_symmetric(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        distance = mantegna_distance(corr)
        np.testing.assert_allclose(distance.to_numpy(), distance.to_numpy().T)

    def test_within_block_closer_than_across_block(self, block_returns):
        """Geometry must inherit the planted structure: same-block pairs
        sit nearer than cross-block pairs."""
        corr, _ = ledoit_wolf_correlation(block_returns)
        distance = mantegna_distance(corr)
        tickers = list(distance.index)
        within, across = [], []
        for i, a in enumerate(tickers):
            for b in tickers[i + 1 :]:
                (within if a[0] == b[0] else across).append(distance.loc[a, b])
        assert np.mean(within) < np.mean(across)

    def test_labels_preserved(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        distance = mantegna_distance(corr)
        assert list(distance.index) == list(corr.index)


class TestValidation:
    def test_bad_diagonal_raises(self):
        corr = _corr([[0.9, 0.5], [0.5, 1.0]], ["A", "B"])
        with pytest.raises(ValueError, match="diagonal"):
            mantegna_distance(corr)

    def test_asymmetric_raises(self):
        corr = _corr([[1.0, 0.5], [0.4, 1.0]], ["A", "B"])
        with pytest.raises(ValueError, match="symmetric"):
            mantegna_distance(corr)

    def test_out_of_range_raises(self):
        corr = _corr([[1.0, 1.5], [1.5, 1.0]], ["A", "B"])
        with pytest.raises(ValueError, match=r"\[-1, 1\]"):
            mantegna_distance(corr)

    def test_non_square_raises(self):
        corr = pd.DataFrame([[1.0, 0.5]], index=["A"], columns=["A", "B"])
        with pytest.raises(ValueError, match="square"):
            mantegna_distance(corr)
