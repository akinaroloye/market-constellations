"""Resumable cache backfill for rate-limited sources.

Usage: python scripts/backfill_cache.py [WINDOW_END]

Fetches every universe ticker not yet in the Parquet cache (for the
exact range the build would use) and stops at the first 429 rather than
burning rate-limit budget on requests that will fail. Re-run until it
reports BACKFILL COMPLETE; each run picks up where the last stopped.

Exit codes: 0 = complete, 2 = stopped at rate limit (re-run later),
1 = unexpected failure.
"""

import sys
from datetime import date

from market_pipeline.config import PipelineConfig
from market_pipeline.datasources import CachingDataSource, FetchError, TiingoDataSource
from market_pipeline.ingestion import fetch_start_for
from market_pipeline.universe import load_universe

window_end = date.fromisoformat(sys.argv[1] if len(sys.argv) > 1 else "2026-06-12")
config = PipelineConfig(window_end=window_end.isoformat())
fetch_start = fetch_start_for(window_end, config.window_days)

source = CachingDataSource(TiingoDataSource(), config.cache_dir)
stocks = load_universe(config.universe_path)

missing = [s.ticker for s in stocks if not source.is_cached(s.ticker, fetch_start, window_end)]

if not missing:
    print(f"BACKFILL COMPLETE: all {len(stocks)} tickers cached")
    sys.exit(0)

fetched = 0
for ticker in missing:
    try:
        source.fetch_daily(ticker, fetch_start, window_end)
        fetched += 1
    except FetchError as exc:
        if "429" in str(exc):
            remaining = len(missing) - fetched
            print(f"PASS: +{fetched} cached, rate-limited at {ticker}, {remaining} remaining")
            sys.exit(2)
        print(f"PASS: non-rate-limit failure on {ticker}: {exc}")
        sys.exit(1)

print(f"BACKFILL COMPLETE: +{fetched} cached, all {len(stocks)} tickers cached")
sys.exit(0)
