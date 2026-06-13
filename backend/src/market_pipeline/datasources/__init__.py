"""Data source adapters.

All sources return the same normalized daily-bar schema (see base.py),
so the rest of the pipeline never knows which vendor supplied the prices.
"""

from market_pipeline.datasources.base import DataSource, FetchError, validate_daily_frame
from market_pipeline.datasources.cache import CachingDataSource
from market_pipeline.datasources.stooq import StooqDataSource
from market_pipeline.datasources.tiingo import TiingoDataSource

__all__ = [
    "CachingDataSource",
    "DataSource",
    "FetchError",
    "StooqDataSource",
    "TiingoDataSource",
    "validate_daily_frame",
]
