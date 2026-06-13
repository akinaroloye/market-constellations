"""Ingestion — alignment, exclusion policy, diagnostics.

Uses fake in-memory data sources; the missing-data scenarios are crafted
so the right ticker is excluded for the right reason.
"""

from datetime import date

import numpy as np
import pandas as pd
import pytest

from market_pipeline.datasources.base import FetchError
from market_pipeline.ingestion import IngestionError, build_price_panel
from market_pipeline.universe import Stock

WINDOW_END = date(2026, 6, 12)


def _stocks(*tickers: str) -> list[Stock]:
    return [Stock(t, f"Test {t}", "technology", "mid") for t in tickers]


class _PanelSource:
    """Fake source serving per-ticker price series from a dict."""

    name = "fake"

    def __init__(self, data: dict[str, pd.Series], fail: set[str] | None = None):
        self._data = data
        self._fail = fail or set()

    def fetch_daily(self, ticker, start, end):
        if ticker in self._fail:
            raise FetchError(f"fake/{ticker}: simulated outage")
        series = self._data[ticker]
        mask = (series.index >= pd.Timestamp(start)) & (series.index <= pd.Timestamp(end))
        return series[mask].to_frame("close")


def _series(n_days: int, end: date = WINDOW_END, drop: list[int] | None = None) -> pd.Series:
    """Business-day price series ending at `end`, optionally with days removed."""
    dates = pd.bdate_range(end=pd.Timestamp(end), periods=n_days, name="date")
    values = 100.0 + np.linspace(0, 5, n_days)
    s = pd.Series(values, index=dates)
    if drop:
        s = s.drop(s.index[drop])
    return s


class TestAlignment:
    def test_builds_dense_panel_of_requested_length(self):
        source = _PanelSource({"AAA": _series(80), "BBB": _series(80)})
        panel, report = build_price_panel(_stocks("AAA", "BBB"), source, WINDOW_END, 20, 0.05)
        assert panel.shape == (21, 2)  # window_days + 1 prices
        assert not panel.isna().any().any()
        assert report.included == 2

    def test_columns_sorted_alphabetically(self):
        source = _PanelSource({"ZZZ": _series(80), "AAA": _series(80), "MMM": _series(80)})
        panel, _ = build_price_panel(_stocks("ZZZ", "AAA", "MMM"), source, WINDOW_END, 20, 0.05)
        assert list(panel.columns) == ["AAA", "MMM", "ZZZ"]

    def test_days_missing_for_one_ticker_dropped_for_all(self):
        # BBB is missing 2 recent days (within the 5% tolerance for a
        # 40-day window's fetch range); those days must disappear from
        # the aligned panel entirely, never be filled.
        full = _series(80)
        gappy = _series(80, drop=[70, 75])
        source = _PanelSource({"AAA": full, "BBB": gappy})
        panel, _ = build_price_panel(_stocks("AAA", "BBB"), source, WINDOW_END, 40, 0.05)
        assert full.index[70] not in panel.index
        assert full.index[75] not in panel.index
        assert not panel.isna().any().any()


class TestExclusionPolicy:
    def test_ticker_over_missing_threshold_is_excluded(self):
        # CCC only has the first half of the history -> way over 5% missing.
        source = _PanelSource(
            {"AAA": _series(80), "BBB": _series(80), "CCC": _series(80).iloc[:40]}
        )
        panel, report = build_price_panel(
            _stocks("AAA", "BBB", "CCC"), source, WINDOW_END, 20, 0.05
        )
        assert "CCC" not in panel.columns
        assert any(r.ticker == "CCC" and "missing" in r.reason for r in report.excluded)

    def test_failed_fetch_is_excluded_with_reason(self):
        source = _PanelSource({"AAA": _series(80), "BBB": _series(80)}, fail={"DDD"})
        panel, report = build_price_panel(
            _stocks("AAA", "BBB", "DDD"), source, WINDOW_END, 20, 0.05
        )
        assert "DDD" not in panel.columns
        assert any(r.ticker == "DDD" and "fetch failed" in r.reason for r in report.excluded)

    def test_too_few_survivors_raises_with_report(self):
        source = _PanelSource({"AAA": _series(80)}, fail={"BBB", "CCC"})
        with pytest.raises(IngestionError, match="fetched successfully"):
            build_price_panel(_stocks("AAA", "BBB", "CCC"), source, WINDOW_END, 20, 0.05)

    def test_insufficient_history_raises(self):
        source = _PanelSource({"AAA": _series(10), "BBB": _series(10)})
        with pytest.raises(IngestionError, match="trading days"):
            build_price_panel(_stocks("AAA", "BBB"), source, WINDOW_END, 20, 0.05)


class TestReport:
    def test_report_counts_and_range(self):
        source = _PanelSource({"AAA": _series(80), "BBB": _series(80)})
        _, report = build_price_panel(_stocks("AAA", "BBB"), source, WINDOW_END, 20, 0.05)
        assert report.requested == 2
        assert report.included == 2
        assert report.panel_days == 21
        assert report.panel_end == "2026-06-12"

    def test_describe_lists_exclusions(self):
        source = _PanelSource({"AAA": _series(80), "BBB": _series(80)}, fail={"EEE"})
        _, report = build_price_panel(_stocks("AAA", "BBB", "EEE"), source, WINDOW_END, 20, 0.05)
        text = report.describe()
        assert "2/3 tickers included" in text
        assert "excluded EEE" in text
