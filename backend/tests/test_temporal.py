"""Temporal pipeline — schedule, rolling build, alignment integration,
determinism, bookmarks. Synthetic panels only; no network."""

import numpy as np
import pandas as pd
import pytest

from conftest import make_block_returns, returns_to_prices
from market_pipeline.config import TemporalConfig
from market_pipeline.series import verify_series, write_series
from market_pipeline.temporal import (
    BOOKMARKS,
    TemporalError,
    build_series_from_panel,
    weekly_window_ends,
)
from market_pipeline.universe import Stock


def _long_panel(n_days: int = 500, seed: int = 5) -> pd.DataFrame:
    """A long synthetic price panel with planted block structure."""
    returns = make_block_returns(n_days=n_days, block_sizes=(5, 5, 5), seed=seed)
    return returns_to_prices(returns)


def _stocks_for(panel: pd.DataFrame) -> list[Stock]:
    sectors = {"A": "technology", "B": "finance", "C": "energy"}
    return [
        Stock(t, f"Synthetic {t}", sectors[t[0]], "mid") for t in panel.columns
    ]


def _config(panel: pd.DataFrame, window_days: int = 60) -> TemporalConfig:
    # Range covers roughly the back half so there's history for the window.
    dates = panel.index
    start = dates[window_days + 20].date().isoformat()
    end = dates[-1].date().isoformat()
    return TemporalConfig(
        range_start=start, range_end=end, window_days=window_days, source="synthetic"
    )


class TestWeeklyWindowEnds:
    def test_one_per_iso_week_within_range(self):
        panel = _long_panel(300)
        ends = weekly_window_ends(panel.index, panel.index[80].date().isoformat(),
                                  panel.index[-1].date().isoformat(), 60)
        # Distinct ISO weeks, each end is a Friday-ish last trading day.
        weeks = {(d.isocalendar().year, d.isocalendar().week) for d in ends}
        assert len(weeks) == len(ends)  # one per week
        assert len(ends) > 10

    def test_excludes_dates_without_enough_history(self):
        panel = _long_panel(300)
        ends = weekly_window_ends(panel.index, panel.index[0].date().isoformat(),
                                  panel.index[-1].date().isoformat(), 60)
        # Every chosen end must have >= 60 prior trading days.
        for d in ends:
            assert panel.index.get_loc(d) >= 60


class TestBuildSeries:
    @pytest.fixture(scope="class")
    def built(self):
        panel = _long_panel()
        stocks = _stocks_for(panel)
        artifact, report = build_series_from_panel(panel, stocks, _config(panel))
        return artifact, report, panel

    def test_produces_multiple_frames(self, built):
        artifact, report, _ = built
        assert len(artifact["frames"]) >= 10
        assert report.n_frames == len(artifact["frames"])

    def test_universe_metadata_stored_once(self, built):
        artifact, _, panel = built
        uni = artifact["universe"]
        assert uni["tickers"] == sorted(panel.columns)
        assert len(uni["names"]) == len(uni["tickers"])
        assert len(uni["sectors"]) == len(uni["tickers"])

    def test_every_frame_well_formed(self, built):
        artifact, _, panel = built
        n = len(panel.columns)
        for frame in artifact["frames"]:
            assert len(frame["positions"]) == n
            assert all(len(p) == 3 for p in frame["positions"])
            assert len(frame["degree"]) == n
            assert len(frame["role"]) == n
            assert len(frame["edges"]) == n - 1  # MST is a spanning tree
            for i, j, w in frame["edges"]:
                assert 0 <= i < n and 0 <= j < n and w > 0
            assert "alignment_error" in frame["summary"]

    def test_first_frame_alignment_error_zero(self, built):
        artifact, _, _ = built
        assert artifact["frames"][0]["summary"]["alignment_error"] == 0.0

    def test_positions_globally_scaled_not_per_frame(self, built):
        """Frames must NOT all share the same RMS — per-frame normalisation
        would erase contraction. A single global scale leaves them varying."""
        artifact, _, _ = built
        rms = [
            float(np.sqrt(np.mean(np.sum(np.array(f["positions"]) ** 2, axis=1))))
            for f in artifact["frames"]
        ]
        assert np.std(rms) > 1e-6  # they genuinely differ frame to frame

    def test_covid_bookmark_present_when_in_range(self):
        # A panel dated around 2020 so the COVID bookmark falls in range.
        returns = make_block_returns(n_days=400, block_sizes=(5, 5, 5), seed=2)
        returns.index = pd.bdate_range("2019-06-03", periods=len(returns), name="date")
        panel = returns_to_prices(returns)
        panel.index = pd.bdate_range("2019-05-31", periods=len(panel), name="date")
        stocks = _stocks_for(panel)
        cfg = TemporalConfig(
            range_start="2019-10-01", range_end=panel.index[-1].date().isoformat(),
            window_days=60, source="synthetic",
        )
        artifact, _ = build_series_from_panel(panel, stocks, cfg)
        ids = {b["id"] for b in artifact["bookmarks"]}
        assert "covid-2020" in ids

    def test_bookmark_excluded_when_out_of_range(self, built):
        artifact, _, _ = built  # 2025-era synthetic dates, COVID out of range
        assert artifact["bookmarks"] == []


class TestDeterminism:
    def test_identical_inputs_identical_hash(self):
        panel = _long_panel()
        stocks = _stocks_for(panel)
        cfg = _config(panel)
        a, _ = build_series_from_panel(panel, stocks, cfg)
        b, _ = build_series_from_panel(panel, stocks, cfg)
        assert a["content_hash"] == b["content_hash"]

    def test_written_series_verifies(self, tmp_path):
        panel = _long_panel()
        stocks = _stocks_for(panel)
        artifact, _ = build_series_from_panel(panel, stocks, _config(panel))
        result = write_series(artifact, tmp_path)
        assert verify_series(result.path)


class TestValidation:
    def test_too_few_windows_raises(self):
        panel = _long_panel(120)
        stocks = _stocks_for(panel)
        # Range too tight to yield >= 2 weekly windows.
        cfg = TemporalConfig(
            range_start=panel.index[100].date().isoformat(),
            range_end=panel.index[104].date().isoformat(),
            window_days=60, source="synthetic",
        )
        with pytest.raises(TemporalError, match="window-ends"):
            build_series_from_panel(panel, stocks, cfg)


def test_bookmarks_seed_has_covid():
    assert any(b["id"] == "covid-2020" for b in BOOKMARKS)
