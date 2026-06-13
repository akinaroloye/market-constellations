"""Log returns — hand-computed values, shape, policy, diagnostics."""

import numpy as np
import pandas as pd
import pytest

from market_pipeline.returns import compute_log_returns, summarize_returns


def _prices(values: dict[str, list[float]]) -> pd.DataFrame:
    n = len(next(iter(values.values())))
    dates = pd.bdate_range("2026-01-05", periods=n, name="date")
    return pd.DataFrame(values, index=dates)


class TestComputeLogReturns:
    def test_hand_computed_values(self):
        panel = _prices({"AAA": [100.0, 110.0, 99.0]})
        returns = compute_log_returns(panel)
        assert returns["AAA"].iloc[0] == pytest.approx(np.log(110 / 100))
        assert returns["AAA"].iloc[1] == pytest.approx(np.log(99 / 110))

    def test_output_one_row_shorter_than_input(self):
        panel = _prices({"AAA": [100.0, 101.0, 102.0, 103.0]})
        assert len(compute_log_returns(panel)) == 3

    def test_constant_price_gives_zero_return(self):
        panel = _prices({"AAA": [100.0, 100.0, 100.0]})
        assert (compute_log_returns(panel) == 0).all().all()

    def test_preserves_columns_and_dates(self):
        panel = _prices({"AAA": [100.0, 101.0], "BBB": [50.0, 49.0]})
        returns = compute_log_returns(panel)
        assert list(returns.columns) == ["AAA", "BBB"]
        assert returns.index[0] == panel.index[1]

    def test_nan_input_raises(self):
        panel = _prices({"AAA": [100.0, float("nan"), 102.0]})
        with pytest.raises(ValueError, match="NaN"):
            compute_log_returns(panel)

    def test_single_row_raises(self):
        panel = _prices({"AAA": [100.0]})
        with pytest.raises(ValueError, match="at least 2"):
            compute_log_returns(panel)

    def test_round_trip_with_synthetic_panel(self, block_returns, block_prices):
        recovered = compute_log_returns(block_prices)
        pd.testing.assert_frame_equal(recovered, block_returns, check_freq=False)


class TestSummarizeReturns:
    def test_identifies_most_volatile_ticker(self):
        rng = np.random.default_rng(3)
        dates = pd.bdate_range("2026-01-05", periods=100, name="date")
        returns = pd.DataFrame(
            {
                "CALM": rng.normal(0, 0.005, 100),
                "WILD": rng.normal(0, 0.05, 100),
            },
            index=dates,
        )
        summary = summarize_returns(returns)
        assert summary.most_volatile_ticker == "WILD"
        assert summary.n_days == 100
        assert summary.n_tickers == 2

    def test_largest_single_move_is_signed(self):
        dates = pd.bdate_range("2026-01-05", periods=3, name="date")
        returns = pd.DataFrame({"AAA": [0.01, -0.20, 0.02]}, index=dates)
        summary = summarize_returns(returns)
        assert summary.largest_single_move == pytest.approx(-0.20)
        assert summary.largest_single_move_ticker == "AAA"

    def test_describe_is_readable(self, block_returns):
        text = summarize_returns(block_returns).describe()
        assert "250 days x 15 tickers" in text
        assert "most volatile" in text
