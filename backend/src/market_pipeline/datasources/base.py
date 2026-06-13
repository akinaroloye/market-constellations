"""DataSource protocol and the normalized daily-bar schema.

Normalized schema — every adapter must return exactly this:

    index:   pd.DatetimeIndex, naive (no tz), strictly increasing, named "date"
    columns: ["close"]  — adjusted close, float64

Only adjusted close is normalized because it is the only field the
correlation pipeline consumes. Adapters may fetch richer payloads but
must reduce to this schema, keeping the seam between vendors minimal.
"""

from __future__ import annotations

from datetime import date
from typing import Protocol, runtime_checkable

import pandas as pd


class FetchError(RuntimeError):
    """Raised when a source cannot deliver usable data for a ticker."""


@runtime_checkable
class DataSource(Protocol):
    """A provider of daily adjusted-close history for one ticker."""

    name: str

    def fetch_daily(self, ticker: str, start: date, end: date) -> pd.DataFrame:
        """Return normalized daily bars for `ticker` over [start, end].

        Must raise FetchError (never return an empty/partial guess) when
        the source has no usable data for the ticker.
        """
        ...


def validate_daily_frame(frame: pd.DataFrame, ticker: str, source: str) -> pd.DataFrame:
    """Enforce the normalized schema; raise FetchError with specifics if violated.

    Adapters call this on their own output — schema bugs surface at the
    source boundary, not three stages later inside the math.
    """
    if list(frame.columns) != ["close"]:
        raise FetchError(f"{source}/{ticker}: columns must be ['close'], got {list(frame.columns)}")
    if frame.empty:
        raise FetchError(f"{source}/{ticker}: no rows returned")
    if not isinstance(frame.index, pd.DatetimeIndex):
        raise FetchError(f"{source}/{ticker}: index must be a DatetimeIndex")
    if frame.index.tz is not None:
        raise FetchError(f"{source}/{ticker}: index must be timezone-naive")
    if not frame.index.is_monotonic_increasing:
        raise FetchError(f"{source}/{ticker}: dates must be strictly increasing")
    if frame.index.has_duplicates:
        raise FetchError(f"{source}/{ticker}: duplicate dates in index")
    if frame["close"].dtype != "float64":
        raise FetchError(f"{source}/{ticker}: close must be float64, got {frame['close'].dtype}")
    if (frame["close"] <= 0).any():
        bad = frame.index[frame["close"] <= 0][0]
        raise FetchError(f"{source}/{ticker}: non-positive close on {bad.date()}")
    if frame["close"].isna().any():
        bad = frame.index[frame["close"].isna()][0]
        raise FetchError(f"{source}/{ticker}: NaN close on {bad.date()}")
    frame.index.name = "date"
    return frame
