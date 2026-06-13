"""Stooq adapter — keyless daily EOD data.

Endpoint: https://stooq.com/q/d/l/?s={symbol}&d1={YYYYMMDD}&d2={YYYYMMDD}&i=d
US tickers map to lowercase with a ".us" suffix (AAPL -> aapl.us).
Berkshire-style dots become hyphens (BRK.B -> brk-b.us).

Data caveat (documented, not hidden): Stooq daily closes are
split-adjusted; dividend adjustment is not guaranteed. For 90-day
correlation windows the dividend effect on log returns is negligible,
but Tiingo is the preferred source when full adjustment matters.
"""

from __future__ import annotations

import io
from datetime import date

import httpx
import pandas as pd

from market_pipeline.datasources.base import FetchError, validate_daily_frame

_BASE_URL = "https://stooq.com/q/d/l/"


def to_stooq_symbol(ticker: str) -> str:
    return ticker.lower().replace(".", "-") + ".us"


def parse_stooq_csv(text: str, ticker: str) -> pd.DataFrame:
    """Parse Stooq's CSV payload into the normalized schema."""
    stripped = text.strip()
    if "requires javascript" in stripped[:500].lower() or "__verify" in stripped[:1000]:
        raise FetchError(
            f"stooq/{ticker}: blocked by Stooq's browser-verification challenge — "
            "Stooq no longer serves programmatic clients; use --source tiingo"
        )
    if not stripped or stripped.startswith("No data") or "<html" in stripped[:200].lower():
        raise FetchError(f"stooq/{ticker}: no data in response")

    try:
        raw = pd.read_csv(io.StringIO(stripped))
    except Exception as exc:
        raise FetchError(f"stooq/{ticker}: unparseable CSV ({exc})") from exc

    expected = {"Date", "Close"}
    if not expected.issubset(raw.columns):
        raise FetchError(f"stooq/{ticker}: missing columns {expected - set(raw.columns)}")

    frame = pd.DataFrame(
        {"close": raw["Close"].astype("float64").to_numpy()},
        index=pd.DatetimeIndex(pd.to_datetime(raw["Date"]), name="date"),
    ).sort_index()

    return validate_daily_frame(frame, ticker, "stooq")


class StooqDataSource:
    name = "stooq"

    def __init__(self, timeout_seconds: float = 30.0) -> None:
        self._client = httpx.Client(timeout=timeout_seconds)

    def fetch_daily(self, ticker: str, start: date, end: date) -> pd.DataFrame:
        params = {
            "s": to_stooq_symbol(ticker),
            "d1": start.strftime("%Y%m%d"),
            "d2": end.strftime("%Y%m%d"),
            "i": "d",
        }
        try:
            response = self._client.get(_BASE_URL, params=params)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise FetchError(f"stooq/{ticker}: HTTP failure ({exc})") from exc

        return parse_stooq_csv(response.text, ticker)
