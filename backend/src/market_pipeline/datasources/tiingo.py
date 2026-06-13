"""Tiingo adapter — fully adjusted daily EOD data (requires TIINGO_API_KEY).

Endpoint: https://api.tiingo.com/tiingo/daily/{ticker}/prices
Uses `adjClose`, which is adjusted for both splits and dividends —
the quality option over Stooq when full adjustment matters.
"""

from __future__ import annotations

import os
from datetime import date

import httpx
import pandas as pd

from market_pipeline.datasources.base import FetchError, validate_daily_frame

_BASE_URL = "https://api.tiingo.com/tiingo/daily"


def parse_tiingo_json(payload: list, ticker: str) -> pd.DataFrame:
    """Parse Tiingo's JSON daily-price payload into the normalized schema."""
    if not isinstance(payload, list) or not payload:
        raise FetchError(f"tiingo/{ticker}: empty or malformed payload")

    try:
        dates = pd.DatetimeIndex(
            pd.to_datetime([row["date"] for row in payload]).tz_localize(None).normalize(),
            name="date",
        )
        closes = [float(row["adjClose"]) for row in payload]
    except (KeyError, TypeError, ValueError) as exc:
        raise FetchError(f"tiingo/{ticker}: missing/invalid fields ({exc})") from exc

    frame = pd.DataFrame({"close": pd.array(closes, dtype="float64")}, index=dates).sort_index()
    return validate_daily_frame(frame, ticker, "tiingo")


class TiingoDataSource:
    name = "tiingo"

    def __init__(self, api_key: str | None = None, timeout_seconds: float = 30.0) -> None:
        key = api_key or os.environ.get("TIINGO_API_KEY")
        if not key:
            raise FetchError("tiingo: TIINGO_API_KEY is not set and no api_key was provided")
        self._key = key
        self._client = httpx.Client(timeout=timeout_seconds)

    def fetch_daily(self, ticker: str, start: date, end: date) -> pd.DataFrame:
        url = f"{_BASE_URL}/{ticker}/prices"
        params = {
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "format": "json",
            "token": self._key,
        }
        try:
            response = self._client.get(url, params=params)
            response.raise_for_status()
            payload = response.json()
        except httpx.HTTPError as exc:
            raise FetchError(f"tiingo/{ticker}: HTTP failure ({exc})") from exc
        except ValueError as exc:
            raise FetchError(f"tiingo/{ticker}: invalid JSON ({exc})") from exc

        return parse_tiingo_json(payload, ticker)
