"""Parquet caching wrapper around any DataSource.

The cache is the reproducibility layer: once a ticker's history is on
disk, the pipeline is re-runnable offline and a snapshot can be traced
to the exact cached files it was built from. Cache keys include the
source name and requested range, so stooq and tiingo never collide.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pandas as pd

from market_pipeline.datasources.base import DataSource, validate_daily_frame


class CachingDataSource:
    """Wraps a DataSource, persisting every successful fetch as Parquet."""

    def __init__(self, inner: DataSource, cache_dir: Path) -> None:
        self._inner = inner
        self._cache_dir = cache_dir
        self.name = inner.name
        # Diagnostics: how this run's data was obtained.
        self.hits = 0
        self.misses = 0

    def _path(self, ticker: str, start: date, end: date) -> Path:
        fname = f"{self.name}_{ticker}_{start.isoformat()}_{end.isoformat()}.parquet"
        return self._cache_dir / fname

    def is_cached(self, ticker: str, start: date, end: date) -> bool:
        return self._path(ticker, start, end).exists()

    def fetch_daily(self, ticker: str, start: date, end: date) -> pd.DataFrame:
        path = self._path(ticker, start, end)
        if path.exists():
            self.hits += 1
            frame = pd.read_parquet(path)
            frame.index = pd.DatetimeIndex(frame.index, name="date")
            return validate_daily_frame(frame, ticker, f"{self.name}-cache")

        frame = self._inner.fetch_daily(ticker, start, end)
        self.misses += 1
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        frame.to_parquet(path)
        return frame

    def describe(self) -> str:
        total = self.hits + self.misses
        return f"cache[{self.name}]: {self.hits}/{total} hits, {self.misses} network fetches"
