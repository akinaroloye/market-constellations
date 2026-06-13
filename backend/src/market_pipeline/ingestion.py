"""Ingestion — fetch the universe and build an aligned adjusted-close panel.

Policy (deliberate, documented, tested):

- The panel is aligned on the INTERSECTION of trading days across all
  included tickers. Prices are never forward-filled: filling manufactures
  zero returns and silently deflates correlations.
- A ticker missing more than `max_missing_fraction` of the union of
  trading days is EXCLUDED and reported by name — exclusions are data,
  not embarrassments.
- A ticker whose fetch fails outright is likewise excluded and reported.

The pipeline needs `window_days + 1` aligned prices to produce
`window_days` returns; ingestion fetches a calendar buffer wide enough
to survive weekends, holidays, and dropped days.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

import pandas as pd

from market_pipeline.datasources.base import DataSource, FetchError
from market_pipeline.universe import Stock

# Calendar days fetched per trading day needed. ~1.55 covers weekends and
# holidays; 2.0 adds margin for exchange closures and sparse history.
_CALENDAR_BUFFER = 2.0


def fetch_start_for(window_end: date, window_days: int) -> date:
    """The fetch range start used for a given window.

    Public so out-of-band tools (cache backfill) compute the exact same
    range — cache keys include the range, so this must be the single
    source of truth.
    """
    n_prices = window_days + 1
    return window_end - timedelta(days=int(n_prices * _CALENDAR_BUFFER) + 10)


@dataclass
class ExclusionRecord:
    ticker: str
    reason: str


@dataclass
class IngestionReport:
    """Diagnostic output: what was asked for, what survived, what didn't."""

    requested: int = 0
    included: int = 0
    excluded: list[ExclusionRecord] = field(default_factory=list)
    panel_start: str = ""
    panel_end: str = ""
    panel_days: int = 0

    def describe(self) -> str:
        lines = [
            f"ingestion: {self.included}/{self.requested} tickers included, "
            f"panel {self.panel_days} trading days ({self.panel_start} -> {self.panel_end})"
        ]
        for record in self.excluded:
            lines.append(f"  excluded {record.ticker}: {record.reason}")
        return "\n".join(lines)


class IngestionError(RuntimeError):
    """Raised when ingestion cannot produce a usable panel."""


def build_price_panel(
    stocks: list[Stock],
    source: DataSource,
    window_end: date,
    window_days: int,
    max_missing_fraction: float,
) -> tuple[pd.DataFrame, IngestionReport]:
    """Fetch all tickers and align into a dense price panel.

    Returns (panel, report) where panel is dates x tickers of adjusted
    closes, trimmed to the last `window_days + 1` aligned trading days,
    with no NaNs. Raises IngestionError if fewer than 2 tickers survive
    or the aligned history is too short.
    """
    n_prices = window_days + 1
    fetch_start = fetch_start_for(window_end, window_days)

    report = IngestionReport(requested=len(stocks))
    series: dict[str, pd.Series] = {}

    for stock in stocks:
        try:
            frame = source.fetch_daily(stock.ticker, fetch_start, window_end)
        except FetchError as exc:
            report.excluded.append(ExclusionRecord(stock.ticker, f"fetch failed: {exc}"))
            continue
        series[stock.ticker] = frame["close"]

    if len(series) < 2:
        raise IngestionError(
            f"only {len(series)} tickers fetched successfully; need at least 2. "
            f"Report:\n{report.describe()}"
        )

    # Outer-join to the union of trading days, then apply the missing-data
    # policy against that union before intersecting.
    panel = pd.DataFrame(series)
    union_days = len(panel.index)

    for ticker in list(panel.columns):
        missing = int(panel[ticker].isna().sum())
        if missing / union_days > max_missing_fraction:
            report.excluded.append(
                ExclusionRecord(
                    ticker,
                    f"missing {missing}/{union_days} days "
                    f"({missing / union_days:.1%} > {max_missing_fraction:.1%} limit)",
                )
            )
            panel = panel.drop(columns=ticker)

    if panel.shape[1] < 2:
        raise IngestionError(
            f"only {panel.shape[1]} tickers survived the missing-data policy. "
            f"Report:\n{report.describe()}"
        )

    # Intersection alignment: drop any day where any included ticker is
    # missing. Never fill.
    panel = panel.dropna(axis=0, how="any")

    if len(panel) < n_prices:
        raise IngestionError(
            f"aligned panel has {len(panel)} trading days; need {n_prices} "
            f"({window_days} returns + 1). Widen the fetch range or reduce window_days. "
            f"Report:\n{report.describe()}"
        )

    panel = panel.iloc[-n_prices:]
    panel = panel[sorted(panel.columns)]

    report.included = panel.shape[1]
    report.panel_start = panel.index[0].date().isoformat()
    report.panel_end = panel.index[-1].date().isoformat()
    report.panel_days = len(panel)

    return panel, report
