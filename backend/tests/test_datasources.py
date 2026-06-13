"""Data source adapters — parsers, schema validation, caching.

No live network in any test: parsers run against saved real-shape
payloads in tests/fixtures/, and the cache is tested with a fake source.
"""

import json
from datetime import date
from pathlib import Path

import pandas as pd
import pytest

from market_pipeline.datasources import (
    CachingDataSource,
    FetchError,
    validate_daily_frame,
)
from market_pipeline.datasources.stooq import parse_stooq_csv, to_stooq_symbol
from market_pipeline.datasources.tiingo import TiingoDataSource, parse_tiingo_json

FIXTURES = Path(__file__).parent / "fixtures"


def _frame(dates: list[str], closes: list[float]) -> pd.DataFrame:
    return pd.DataFrame(
        {"close": pd.array(closes, dtype="float64")},
        index=pd.DatetimeIndex(pd.to_datetime(dates), name="date"),
    )


class TestStooqParser:
    def test_parses_sample_payload(self):
        text = (FIXTURES / "stooq_aapl_sample.csv").read_text()
        frame = parse_stooq_csv(text, "AAPL")
        assert list(frame.columns) == ["close"]
        assert len(frame) == 8
        assert frame["close"].iloc[0] == pytest.approx(244.62)
        assert frame.index[0] == pd.Timestamp("2026-01-05")

    def test_dates_sorted_ascending(self):
        text = (FIXTURES / "stooq_aapl_sample.csv").read_text()
        frame = parse_stooq_csv(text, "AAPL")
        assert frame.index.is_monotonic_increasing

    def test_no_data_response_raises(self):
        with pytest.raises(FetchError, match="no data"):
            parse_stooq_csv("No data", "FAKE")

    def test_empty_response_raises(self):
        with pytest.raises(FetchError, match="no data"):
            parse_stooq_csv("", "FAKE")

    def test_html_error_page_raises(self):
        with pytest.raises(FetchError, match="no data"):
            parse_stooq_csv("<html><body>Exceeded daily hits</body></html>", "AAPL")

    def test_browser_challenge_page_diagnosed_explicitly(self):
        """Stooq's bot-protection page must produce an actionable error,
        not a generic 'no data'."""
        challenge = (FIXTURES / "stooq_challenge_sample.html").read_text()
        with pytest.raises(FetchError, match="browser-verification"):
            parse_stooq_csv(challenge, "AAPL")

    def test_missing_close_column_raises(self):
        with pytest.raises(FetchError, match="missing columns"):
            parse_stooq_csv("Date,Open\n2026-01-05,242.15\n", "AAPL")

    def test_symbol_mapping(self):
        assert to_stooq_symbol("AAPL") == "aapl.us"
        assert to_stooq_symbol("BRK.B") == "brk-b.us"


class TestTiingoParser:
    def test_parses_sample_payload(self):
        payload = json.loads((FIXTURES / "tiingo_aapl_sample.json").read_text())
        frame = parse_tiingo_json(payload, "AAPL")
        assert list(frame.columns) == ["close"]
        assert len(frame) == 5
        assert frame["close"].iloc[-1] == pytest.approx(248.12)

    def test_timezone_stripped(self):
        payload = json.loads((FIXTURES / "tiingo_aapl_sample.json").read_text())
        frame = parse_tiingo_json(payload, "AAPL")
        assert frame.index.tz is None
        assert frame.index[0] == pd.Timestamp("2026-01-05")

    def test_uses_adj_close_not_close(self):
        payload = [
            {"date": "2026-01-05T00:00:00.000Z", "close": 100.0, "adjClose": 50.0},
        ]
        frame = parse_tiingo_json(payload, "SPLIT")
        assert frame["close"].iloc[0] == pytest.approx(50.0)

    def test_empty_payload_raises(self):
        with pytest.raises(FetchError, match="empty or malformed"):
            parse_tiingo_json([], "FAKE")

    def test_missing_adj_close_raises(self):
        with pytest.raises(FetchError, match="missing/invalid"):
            parse_tiingo_json([{"date": "2026-01-05T00:00:00.000Z"}], "AAPL")

    def test_missing_api_key_raises(self, monkeypatch):
        monkeypatch.delenv("TIINGO_API_KEY", raising=False)
        with pytest.raises(FetchError, match="TIINGO_API_KEY"):
            TiingoDataSource()


class TestSchemaValidation:
    def test_accepts_valid_frame(self):
        frame = _frame(["2026-01-05", "2026-01-06"], [100.0, 101.0])
        validated = validate_daily_frame(frame, "OK", "test")
        assert validated.index.name == "date"

    def test_rejects_empty(self):
        frame = _frame([], [])
        with pytest.raises(FetchError, match="no rows"):
            validate_daily_frame(frame, "EMPTY", "test")

    def test_rejects_negative_close(self):
        frame = _frame(["2026-01-05"], [-5.0])
        with pytest.raises(FetchError, match="non-positive"):
            validate_daily_frame(frame, "NEG", "test")

    def test_rejects_nan_close(self):
        frame = _frame(["2026-01-05"], [float("nan")])
        with pytest.raises(FetchError, match="NaN"):
            validate_daily_frame(frame, "NAN", "test")

    def test_rejects_duplicate_dates(self):
        frame = _frame(["2026-01-05", "2026-01-05"], [100.0, 101.0])
        with pytest.raises(FetchError, match="duplicate"):
            validate_daily_frame(frame, "DUP", "test")

    def test_rejects_extra_columns(self):
        frame = _frame(["2026-01-05"], [100.0])
        frame["volume"] = 1000
        with pytest.raises(FetchError, match="columns"):
            validate_daily_frame(frame, "EXTRA", "test")


class _CountingFakeSource:
    """Fake DataSource that counts fetches and returns a fixed frame."""

    name = "fake"

    def __init__(self):
        self.calls = 0

    def fetch_daily(self, ticker, start, end):
        self.calls += 1
        return _frame(["2026-01-05", "2026-01-06", "2026-01-07"], [100.0, 101.0, 102.0])


class TestCachingDataSource:
    def test_first_fetch_hits_network_second_hits_cache(self, tmp_path):
        inner = _CountingFakeSource()
        cached = CachingDataSource(inner, tmp_path)
        start, end = date(2026, 1, 5), date(2026, 1, 7)

        first = cached.fetch_daily("AAPL", start, end)
        second = cached.fetch_daily("AAPL", start, end)

        assert inner.calls == 1
        assert cached.hits == 1 and cached.misses == 1
        pd.testing.assert_frame_equal(first, second)

    def test_different_ranges_cached_separately(self, tmp_path):
        inner = _CountingFakeSource()
        cached = CachingDataSource(inner, tmp_path)

        cached.fetch_daily("AAPL", date(2026, 1, 5), date(2026, 1, 7))
        cached.fetch_daily("AAPL", date(2026, 1, 5), date(2026, 1, 8))

        assert inner.calls == 2

    def test_cache_file_named_by_source_ticker_range(self, tmp_path):
        cached = CachingDataSource(_CountingFakeSource(), tmp_path)
        cached.fetch_daily("MSFT", date(2026, 1, 5), date(2026, 1, 7))
        expected = tmp_path / "fake_MSFT_2026-01-05_2026-01-07.parquet"
        assert expected.exists()

    def test_describe_reports_hit_ratio(self, tmp_path):
        cached = CachingDataSource(_CountingFakeSource(), tmp_path)
        start, end = date(2026, 1, 5), date(2026, 1, 7)
        cached.fetch_daily("AAPL", start, end)
        cached.fetch_daily("AAPL", start, end)
        text = cached.describe()
        assert "1/2 hits" in text
        assert "1 network fetches" in text
