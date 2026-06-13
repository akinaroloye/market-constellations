"""One-ticker Tiingo smoke test — verifies key, connectivity, and parsing.

Usage: python scripts/smoke_tiingo.py [TICKER]

Note: Tiingo's free tier rate-limits UNIQUE symbols per hour, so probing
an already-fetched symbol can succeed while new symbols are still
blocked. To probe whether a rate-limited build can resume, pass a ticker
that previously 429'd.
"""

import sys
from datetime import date

from market_pipeline.datasources.tiingo import TiingoDataSource

ticker = sys.argv[1] if len(sys.argv) > 1 else "AAPL"
src = TiingoDataSource()
frame = src.fetch_daily(ticker, date(2026, 3, 1), date(2026, 6, 12))
print(
    f"{ticker}: {len(frame)} rows, {frame.index[0].date()} -> {frame.index[-1].date()}, "
    f"last close {frame['close'].iloc[-1]:.2f}"
)
