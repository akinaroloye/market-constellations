"""Correlation estimators — hand-computed cases, matrix properties,
shrinkage direction, planted-structure recovery."""

import numpy as np
import pandas as pd
import pytest

from conftest import make_block_returns
from market_pipeline.correlation import (
    ledoit_wolf_correlation,
    sample_correlation,
)


def _panel(values: dict[str, list[float]]) -> pd.DataFrame:
    n = len(next(iter(values.values())))
    dates = pd.bdate_range("2026-01-05", periods=n, name="date")
    return pd.DataFrame(values, index=dates)


class TestSampleCorrelation:
    def test_hand_computed_two_asset_case(self):
        # B = 2*A exactly -> correlation 1. C = -A -> correlation -1.
        a = [0.01, -0.02, 0.015, 0.003, -0.011]
        panel = _panel({"A": a, "B": [2 * x for x in a], "C": [-x for x in a]})
        matrix, _ = sample_correlation(panel)
        assert matrix.loc["A", "B"] == pytest.approx(1.0)
        assert matrix.loc["A", "C"] == pytest.approx(-1.0)
        assert matrix.loc["B", "C"] == pytest.approx(-1.0)

    def test_matches_pandas_corr(self, block_returns):
        matrix, _ = sample_correlation(block_returns)
        expected = block_returns.corr()
        np.testing.assert_allclose(matrix.to_numpy(), expected.to_numpy(), atol=1e-12)


class TestMatrixProperties:
    @pytest.fixture(params=["sample", "ledoit-wolf"])
    def estimated(self, request, block_returns):
        fn = sample_correlation if request.param == "sample" else ledoit_wolf_correlation
        return fn(block_returns)

    def test_symmetric(self, estimated):
        matrix, _ = estimated
        np.testing.assert_allclose(matrix.to_numpy(), matrix.to_numpy().T)

    def test_unit_diagonal(self, estimated):
        matrix, _ = estimated
        np.testing.assert_allclose(np.diag(matrix.to_numpy()), 1.0)

    def test_entries_in_range(self, estimated):
        matrix, _ = estimated
        assert matrix.to_numpy().min() >= -1.0
        assert matrix.to_numpy().max() <= 1.0

    def test_positive_semidefinite(self, estimated):
        matrix, _ = estimated
        eigenvalues = np.linalg.eigvalsh(matrix.to_numpy())
        assert eigenvalues.min() >= -1e-10

    def test_labels_preserved(self, estimated, block_returns):
        matrix, _ = estimated
        assert list(matrix.index) == list(block_returns.columns)
        assert list(matrix.columns) == list(block_returns.columns)


class TestLedoitWolfShrinkage:
    def test_offdiagonals_shrunk_toward_zero(self, block_returns):
        """The defining property: |LW correlation| <= |sample| off-diagonal
        on average — shrinkage pulls noise toward the identity target."""
        sample, _ = sample_correlation(block_returns)
        shrunk, _ = ledoit_wolf_correlation(block_returns)
        mask = ~np.eye(sample.shape[0], dtype=bool)
        assert (
            np.abs(shrunk.to_numpy()[mask]).mean()
            < np.abs(sample.to_numpy()[mask]).mean()
        )

    def test_alpha_in_unit_interval(self, block_returns):
        _, summary = ledoit_wolf_correlation(block_returns)
        assert summary.shrinkage_alpha is not None
        assert 0.0 < summary.shrinkage_alpha <= 1.0

    def test_more_assets_than_observations_handled(self):
        """The N > T regime — exactly where the sample estimator degrades
        and the production universe (~120 assets, 90 obs) lives."""
        returns = make_block_returns(n_days=60, block_sizes=(40, 40), seed=11)
        matrix, summary = ledoit_wolf_correlation(returns)
        eigenvalues = np.linalg.eigvalsh(matrix.to_numpy())
        assert eigenvalues.min() >= -1e-10
        assert summary.shrinkage_alpha > 0.0

    def test_planted_block_structure_recovered(self, block_returns):
        """Within-block pairs must come out clearly more correlated than
        across-block pairs (truth: 0.7 vs 0.05)."""
        matrix, _ = ledoit_wolf_correlation(block_returns)
        tickers = list(matrix.index)
        within, across = [], []
        for i, a in enumerate(tickers):
            for b in tickers[i + 1 :]:
                (within if a[0] == b[0] else across).append(matrix.loc[a, b])
        assert np.mean(within) > 0.4
        assert np.mean(across) < 0.2
        assert np.mean(within) > np.mean(across) + 0.3


class TestValidation:
    def test_nan_raises(self):
        panel = _panel({"A": [0.01, float("nan"), 0.02], "B": [0.01, 0.02, 0.03]})
        with pytest.raises(ValueError, match="NaN"):
            sample_correlation(panel)

    def test_zero_variance_ticker_raises_by_name(self):
        panel = _panel({"FLAT": [0.0, 0.0, 0.0, 0.0], "B": [0.01, -0.02, 0.03, 0.01]})
        with pytest.raises(ValueError, match="FLAT"):
            sample_correlation(panel)

    def test_too_few_observations_raises(self):
        panel = _panel({"A": [0.01, 0.02], "B": [0.03, 0.01]})
        with pytest.raises(ValueError, match="at least 3"):
            ledoit_wolf_correlation(panel)


class TestSummary:
    def test_summary_statistics_consistent_with_matrix(self, block_returns):
        matrix, summary = ledoit_wolf_correlation(block_returns)
        values = matrix.to_numpy()[~np.eye(matrix.shape[0], dtype=bool)]
        assert summary.mean_pairwise == pytest.approx(values.mean())
        assert summary.max_pairwise == pytest.approx(values.max())
        assert summary.n_assets == 15
        assert summary.n_observations == 250

    def test_describe_is_readable(self, block_returns):
        _, summary = ledoit_wolf_correlation(block_returns)
        text = summary.describe()
        assert "ledoit-wolf" in text
        assert "alpha=" in text
        assert "15 assets" in text
