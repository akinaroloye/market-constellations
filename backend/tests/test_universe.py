"""Universe loading and integrity validation."""

import pytest

from market_pipeline.config import DEFAULT_UNIVERSE_PATH
from market_pipeline.universe import (
    VALID_CAP_TIERS,
    VALID_SECTORS,
    Stock,
    UniverseError,
    describe_universe,
    load_universe,
)

# The frontend's original 50 tickers — must remain a strict subset of the
# backend universe so Phase 1 stars always have positions in Phase 2.
FRONTEND_50 = {
    "AAPL", "MSFT", "NVDA", "GOOGL", "META", "AMZN", "TSLA", "AMD", "CRM", "INTC",
    "JPM", "BAC", "GS", "MS", "V", "MA", "BLK", "C", "WFC", "AXP",
    "JNJ", "UNH", "LLY", "ABBV", "PFE", "MRK", "ABT", "TMO", "DHR", "CVS",
    "XOM", "CVX", "COP", "SLB", "EOG", "OXY", "PSX", "VLO", "HAL", "MPC",
    "WMT", "HD", "MCD", "NKE", "COST", "SBUX", "TGT", "DIS", "KO", "LOW",
}


@pytest.fixture(scope="module")
def universe():
    return load_universe(DEFAULT_UNIVERSE_PATH)


class TestCommittedUniverse:
    def test_loads_at_least_100_stocks(self, universe):
        assert len(universe) >= 100

    def test_all_tickers_unique(self, universe):
        tickers = [s.ticker for s in universe]
        assert len(tickers) == len(set(tickers))

    def test_frontend_50_is_strict_subset(self, universe):
        tickers = {s.ticker for s in universe}
        missing = FRONTEND_50 - tickers
        assert not missing, f"frontend tickers missing from universe: {missing}"
        assert len(tickers) > len(FRONTEND_50)

    def test_all_sectors_valid(self, universe):
        for s in universe:
            assert s.sector in VALID_SECTORS

    def test_all_cap_tiers_valid(self, universe):
        for s in universe:
            assert s.cap_tier in VALID_CAP_TIERS

    def test_covers_all_ten_sectors(self, universe):
        assert {s.sector for s in universe} == VALID_SECTORS

    def test_every_sector_has_at_least_5_stocks(self, universe):
        counts: dict[str, int] = {}
        for s in universe:
            counts[s.sector] = counts.get(s.sector, 0) + 1
        thin = {sec: n for sec, n in counts.items() if n < 5}
        assert not thin, f"sectors with <5 stocks: {thin}"

    def test_all_names_nonempty(self, universe):
        for s in universe:
            assert s.name


class TestValidation:
    def _write(self, tmp_path, text):
        p = tmp_path / "universe.csv"
        p.write_text(text, encoding="utf-8")
        return p

    def test_missing_file_raises(self, tmp_path):
        with pytest.raises(UniverseError, match="not found"):
            load_universe(tmp_path / "nope.csv")

    def test_wrong_columns_raise(self, tmp_path):
        p = self._write(tmp_path, "symbol,name\nAAPL,Apple\n")
        with pytest.raises(UniverseError, match="columns"):
            load_universe(p)

    def test_empty_universe_raises(self, tmp_path):
        p = self._write(tmp_path, "ticker,name,sector,cap_tier\n")
        with pytest.raises(UniverseError, match="no stocks"):
            load_universe(p)

    def test_duplicate_ticker_raises(self, tmp_path):
        p = self._write(
            tmp_path,
            "ticker,name,sector,cap_tier\n"
            "AAPL,Apple,technology,large\n"
            "AAPL,Apple Again,technology,large\n",
        )
        with pytest.raises(UniverseError, match="duplicate"):
            load_universe(p)

    def test_lowercase_ticker_raises(self, tmp_path):
        p = self._write(tmp_path, "ticker,name,sector,cap_tier\naapl,Apple,technology,large\n")
        with pytest.raises(UniverseError, match="invalid ticker"):
            load_universe(p)

    def test_invalid_sector_raises(self, tmp_path):
        p = self._write(tmp_path, "ticker,name,sector,cap_tier\nAAPL,Apple,tech,large\n")
        with pytest.raises(UniverseError, match="invalid sector"):
            load_universe(p)

    def test_invalid_cap_tier_raises(self, tmp_path):
        p = self._write(tmp_path, "ticker,name,sector,cap_tier\nAAPL,Apple,technology,mega\n")
        with pytest.raises(UniverseError, match="invalid cap_tier"):
            load_universe(p)

    def test_error_message_includes_line_number(self, tmp_path):
        p = self._write(
            tmp_path,
            "ticker,name,sector,cap_tier\n"
            "AAPL,Apple,technology,large\n"
            "MSFT,Microsoft,badsector,large\n",
        )
        with pytest.raises(UniverseError, match="line 3"):
            load_universe(p)


class TestDescribe:
    def test_describe_reports_count_and_sectors(self):
        stocks = [
            Stock("AAPL", "Apple", "technology", "large"),
            Stock("MSFT", "Microsoft", "technology", "large"),
            Stock("JPM", "JPMorgan Chase", "finance", "large"),
        ]
        text = describe_universe(stocks)
        assert "3 stocks" in text
        assert "technology=2" in text
        assert "finance=1" in text
