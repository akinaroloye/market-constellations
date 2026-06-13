"""Curated stock universe — loading and integrity validation.

The universe is configuration, not data: it is committed to the repo and
changes to it are deliberate, reviewed decisions. The frontend's original
50 tickers are a strict subset.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path

VALID_SECTORS = frozenset(
    {
        "technology",
        "finance",
        "healthcare",
        "energy",
        "consumer",
        "industrials",
        "materials",
        "utilities",
        "communications",
        "real_estate",
    }
)

VALID_CAP_TIERS = frozenset({"large", "mid", "small"})

REQUIRED_COLUMNS = ("ticker", "name", "sector", "cap_tier")


class UniverseError(ValueError):
    """Raised when the universe file fails integrity validation."""


@dataclass(frozen=True)
class Stock:
    ticker: str
    name: str
    sector: str
    cap_tier: str


def load_universe(path: Path) -> list[Stock]:
    """Load and validate the universe CSV.

    Raises UniverseError with a precise message on any integrity failure —
    a malformed universe must never reach the pipeline.
    """
    if not path.exists():
        raise UniverseError(f"universe file not found: {path}")

    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames is None or tuple(reader.fieldnames) != REQUIRED_COLUMNS:
            raise UniverseError(
                f"universe columns must be {REQUIRED_COLUMNS}, got {reader.fieldnames}"
            )
        rows = list(reader)

    if not rows:
        raise UniverseError("universe file contains no stocks")

    stocks: list[Stock] = []
    seen: set[str] = set()
    for line_no, row in enumerate(rows, start=2):  # header is line 1
        ticker = (row["ticker"] or "").strip()
        name = (row["name"] or "").strip()
        sector = (row["sector"] or "").strip()
        cap_tier = (row["cap_tier"] or "").strip()

        if not ticker or not ticker.isupper() or not (1 <= len(ticker) <= 5):
            raise UniverseError(f"line {line_no}: invalid ticker {ticker!r}")
        if ticker in seen:
            raise UniverseError(f"line {line_no}: duplicate ticker {ticker!r}")
        if not name:
            raise UniverseError(f"line {line_no}: missing name for {ticker}")
        if sector not in VALID_SECTORS:
            raise UniverseError(f"line {line_no}: invalid sector {sector!r} for {ticker}")
        if cap_tier not in VALID_CAP_TIERS:
            raise UniverseError(f"line {line_no}: invalid cap_tier {cap_tier!r} for {ticker}")

        seen.add(ticker)
        stocks.append(Stock(ticker=ticker, name=name, sector=sector, cap_tier=cap_tier))

    return stocks


def describe_universe(stocks: list[Stock]) -> str:
    """One-paragraph diagnostic summary of the loaded universe."""
    by_sector: dict[str, int] = {}
    for s in stocks:
        by_sector[s.sector] = by_sector.get(s.sector, 0) + 1
    sector_parts = ", ".join(f"{sec}={n}" for sec, n in sorted(by_sector.items()))
    return f"universe: {len(stocks)} stocks across {len(by_sector)} sectors ({sector_parts})"
