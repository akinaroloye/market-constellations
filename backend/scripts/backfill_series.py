"""Resumable wide-history backfill for the temporal (series) pipeline.

Usage: python scripts/backfill_series.py RANGE_START RANGE_END

Fetches each universe ticker ONCE over the full [fetch_start, range_end]
range the series build needs (fetch_start precedes range_start by the
trailing window). Stops at the first 429 instead of burning rate-limit
budget; re-run until it prints BACKFILL COMPLETE.

Exit codes: 0 = complete, 2 = rate-limited (re-run later), 1 = failure.
"""

import sys
from datetime import date, timedelta

from market_pipeline.config import DEFAULT_CACHE_DIR, DEFAULT_UNIVERSE_PATH
from market_pipeline.datasources import CachingDataSource, FetchError, TiingoDataSource
from market_pipeline.universe import load_universe

range_start = date.fromisoformat(sys.argv[1] if len(sys.argv) > 1 else "2019-01-01")
range_end = date.fromisoformat(sys.argv[2] if len(sys.argv) > 2 else "2026-06-12")

# Must match temporal.run_temporal_pipeline's fetch_start (window_days=90).
n_prices = 90 + 1
fetch_start = range_start - timedelta(days=int(n_prices * 2.0) + 30)

source = CachingDataSource(TiingoDataSource(), DEFAULT_CACHE_DIR)
stocks = load_universe(DEFAULT_UNIVERSE_PATH)

missing = [s.ticker for s in stocks if not source.is_cached(s.ticker, fetch_start, range_end)]
if not missing:
    print(f"BACKFILL COMPLETE: all {len(stocks)} tickers cached for {fetch_start}..{range_end}")
    sys.exit(0)

fetched = 0
for ticker in missing:
    try:
        source.fetch_daily(ticker, fetch_start, range_end)
        fetched += 1
    except FetchError as exc:
        if "429" in str(exc):
            print(f"PASS: +{fetched} cached, rate-limited at {ticker}, "
                  f"{len(missing) - fetched} remaining")
            sys.exit(2)
        print(f"PASS: non-rate-limit failure on {ticker}: {exc}")
        sys.exit(1)

print(f"BACKFILL COMPLETE: +{fetched} cached, all {len(stocks)} tickers cached")
sys.exit(0)
