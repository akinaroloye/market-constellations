"""Temporal pipeline — roll the per-window pipeline through history.

Produces a deterministic series artifact: for each weekly window-end,
slice a trailing window from the wide cached panel and run the existing
Phase 2A/2B stages, then align the whole sequence with Procrustes so the
motion is genuine structural change (see alignment.py).

The frontend renders the series; it never recomputes structure.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np
import pandas as pd

from market_pipeline.alignment import align_series, apply_global_scale
from market_pipeline.config import TemporalConfig
from market_pipeline.correlation import ledoit_wolf_correlation
from market_pipeline.datasources import CachingDataSource
from market_pipeline.datasources.base import DataSource, FetchError
from market_pipeline.distance import mantegna_distance
from market_pipeline.embedding import canonical_orientation, embed_raw
from market_pipeline.mst import classify_nodes, extract_mst
from market_pipeline.returns import compute_log_returns
from market_pipeline.series import FrameData, SeriesResult, build_series_artifact, write_series
from market_pipeline.universe import Stock, load_universe

# Bookmarks are pure data — adding 2008 / SVB / etc. later needs no code
# change, only entries here (and a range that covers them).
BOOKMARKS: list[dict] = [
    {
        "id": "covid-2020",
        "label": "COVID Crash",
        "date": "2020-03-20",
        "description": "Fastest correlation spike in market history",
    },
]

_CALENDAR_BUFFER = 2.0


@dataclass
class TemporalReport:
    """Diagnostic output for a series build."""

    requested_tickers: int
    included_tickers: int
    excluded: list[tuple[str, str]] = field(default_factory=list)
    n_frames: int = 0
    panel_start: str = ""
    panel_end: str = ""
    global_scale: float = 1.0
    max_alignment_residual: float = 0.0
    mean_alignment_residual: float = 0.0

    def describe(self) -> str:
        lines = [
            f"temporal: {self.included_tickers}/{self.requested_tickers} tickers, "
            f"{self.n_frames} weekly frames ({self.panel_start} -> {self.panel_end})",
            f"  global scale {self.global_scale:.4f} | alignment residual "
            f"mean {self.mean_alignment_residual:.4f}, max {self.max_alignment_residual:.4f}",
        ]
        for ticker, reason in self.excluded:
            lines.append(f"  excluded {ticker}: {reason}")
        return "\n".join(lines)


class TemporalError(RuntimeError):
    """Raised when a series cannot be built."""


def weekly_window_ends(
    trading_days: pd.DatetimeIndex,
    range_start: str,
    range_end: str,
    window_days: int,
) -> list[pd.Timestamp]:
    """Last trading day of each ISO week in [range_start, range_end] that
    has at least `window_days` prior trading days available in the panel."""
    start = pd.Timestamp(range_start)
    end = pd.Timestamp(range_end)

    frame = pd.DataFrame({"pos": range(len(trading_days))}, index=trading_days)
    iso = trading_days.isocalendar()
    frame["year"] = iso["year"].to_numpy()
    frame["week"] = iso["week"].to_numpy()

    # Last trading day within each ISO week.
    week_ends = frame.groupby(["year", "week"]).tail(1)
    in_range = week_ends[(week_ends.index >= start) & (week_ends.index <= end)]
    # Need window_days+1 prices => index position >= window_days.
    has_history = in_range[in_range["pos"] >= window_days]
    return list(has_history.index)


def build_wide_panel(
    stocks: list[Stock],
    source: DataSource,
    fetch_start: date,
    range_end: date,
    max_missing_fraction: float,
) -> tuple[pd.DataFrame, TemporalReport]:
    """Fetch each ticker once over the full range and build a dense panel
    of the constant-membership universe (tickers with continuous history).

    Intersection alignment; never forward-filled. Tickers not spanning the
    range or too gappy are excluded and reported (data honesty)."""
    report = TemporalReport(requested_tickers=len(stocks), included_tickers=0)
    series: dict[str, pd.Series] = {}
    for stock in stocks:
        try:
            frame = source.fetch_daily(stock.ticker, fetch_start, range_end)
        except FetchError as exc:
            report.excluded.append((stock.ticker, f"fetch failed: {exc}"))
            continue
        series[stock.ticker] = frame["close"]

    if len(series) < 2:
        raise TemporalError(f"only {len(series)} tickers fetched; need >= 2")

    panel = pd.DataFrame(series)
    union_days = len(panel.index)
    start_ts, end_ts = pd.Timestamp(fetch_start), pd.Timestamp(range_end)

    for ticker in list(panel.columns):
        col = panel[ticker]
        missing = int(col.isna().sum())
        first, last = col.first_valid_index(), col.last_valid_index()
        # Must span the range (start within ~2 weeks) and be dense enough.
        if first is None or first > start_ts + pd.Timedelta(days=14):
            report.excluded.append((ticker, f"history starts {first} (after range start)"))
            panel = panel.drop(columns=ticker)
        elif last is None or last < end_ts - pd.Timedelta(days=14):
            report.excluded.append((ticker, f"history ends {last} (before range end)"))
            panel = panel.drop(columns=ticker)
        elif missing / union_days > max_missing_fraction:
            report.excluded.append(
                (ticker, f"missing {missing}/{union_days} ({missing / union_days:.1%})")
            )
            panel = panel.drop(columns=ticker)

    if panel.shape[1] < 2:
        raise TemporalError(f"only {panel.shape[1]} tickers survived membership rules")

    panel = panel.dropna(axis=0, how="any")
    panel = panel[sorted(panel.columns)]  # fixed canonical ticker order

    report.included_tickers = panel.shape[1]
    report.panel_start = panel.index[0].date().isoformat()
    report.panel_end = panel.index[-1].date().isoformat()
    return panel, report


def build_series_from_panel(
    panel: pd.DataFrame,
    stocks: list[Stock],
    config: TemporalConfig,
) -> tuple[dict, TemporalReport]:
    """Roll the pipeline over `panel` (dense, sorted-ticker columns) and
    assemble the aligned, globally-scaled series artifact.

    Pure given the panel — no network — so this is the unit-test entry point."""
    tickers = list(panel.columns)
    stock_by_ticker = {s.ticker: s for s in stocks}
    if not all(t in stock_by_ticker for t in tickers):
        raise TemporalError("panel contains tickers absent from the universe")

    window_ends = weekly_window_ends(
        panel.index, config.range_start, config.range_end, config.window_days
    )
    if len(window_ends) < 2:
        raise TemporalError(
            f"only {len(window_ends)} window-ends in range; need >= 2 for a series"
        )

    n_prices = config.window_days + 1
    raw_positions: list[np.ndarray] = []
    per_frame: list[dict] = []
    prev_raw: np.ndarray | None = None  # warm-start for temporal continuity

    for wend in window_ends:
        end_pos = panel.index.get_loc(wend)
        window = panel.iloc[end_pos - n_prices + 1 : end_pos + 1]
        returns = compute_log_returns(window)
        corr, corr_summary = ledoit_wolf_correlation(returns)
        distance = mantegna_distance(corr)

        # Warm-start each window from the previous solution so consecutive
        # embeddings are continuous, not independent local minima.
        positions, stress_1, _ = embed_raw(
            distance,
            dimensions=config.embedding_dimensions,
            seed=config.embedding_seed,
            n_init=config.embedding_n_init,
            init=prev_raw,
        )
        prev_raw = positions
        edges, _ = extract_mst(distance)
        structure = classify_nodes(edges, tickers)
        index_of = {t: i for i, t in enumerate(tickers)}

        per_frame.append(
            {
                "window_end": wend.date().isoformat(),
                "degree": [structure[t].degree for t in tickers],
                "role": [structure[t].role for t in tickers],
                "edges": [(index_of[e.a], index_of[e.b], e.weight) for e in edges],
                "summary": {
                    "n_observations": corr_summary.n_observations,
                    "mean_pairwise_correlation": corr_summary.mean_pairwise,
                    "median_pairwise_correlation": corr_summary.median_pairwise,
                    "shrinkage_alpha": corr_summary.shrinkage_alpha,
                    "embedding_stress_1": stress_1,
                    "n_edges": len(edges),
                },
            }
        )
        raw_positions.append(positions)

    # Anchor frame 0 (orient, absolute scale), Procrustes-chain the rest,
    # then one global scale so the median frame fills the camera.
    raw_positions[0] = canonical_orientation(raw_positions[0], None)
    aligned, residuals = align_series(raw_positions)
    scaled, global_scale = apply_global_scale(aligned, config.target_rms_radius)

    frames: list[FrameData] = []
    for meta, coords, resid in zip(per_frame, scaled, residuals, strict=True):
        summary = {**meta["summary"], "alignment_error": float(resid)}
        frames.append(
            FrameData(
                window_end=meta["window_end"],
                positions=[[float(x) for x in row] for row in coords],
                degree=meta["degree"],
                role=meta["role"],
                edges=meta["edges"],
                summary=summary,
            )
        )

    bookmarks = [
        b for b in BOOKMARKS if config.range_start <= b["date"] <= config.range_end
    ]

    artifact = build_series_artifact(config, tickers, stock_by_ticker, frames, bookmarks)

    report = TemporalReport(
        requested_tickers=len(stocks),
        included_tickers=len(tickers),
        n_frames=len(frames),
        panel_start=panel.index[0].date().isoformat(),
        panel_end=panel.index[-1].date().isoformat(),
        global_scale=global_scale,
        max_alignment_residual=float(max(residuals)),
        mean_alignment_residual=float(np.mean(residuals)),
    )
    return artifact, report


def run_temporal_pipeline(
    config: TemporalConfig, source: DataSource | None = None
) -> tuple[SeriesResult, TemporalReport]:
    """Fetch history, build the dense panel, roll + align, write the series."""
    stocks = load_universe(config.universe_path)
    src = source if source is not None else _make_source(config)

    n_prices = config.window_days + 1
    fetch_start = date.fromisoformat(config.range_start) - timedelta(
        days=int(n_prices * _CALENDAR_BUFFER) + 30
    )

    panel, panel_report = build_wide_panel(
        stocks, src, fetch_start, date.fromisoformat(config.range_end),
        config.max_missing_fraction,
    )
    kept = [s for s in stocks if s.ticker in set(panel.columns)]
    artifact, report = build_series_from_panel(panel, kept, config)
    report.excluded = panel_report.excluded
    result = write_series(artifact, config.series_dir)
    return result, report


def _make_source(config: TemporalConfig) -> CachingDataSource:
    from market_pipeline.datasources import StooqDataSource, TiingoDataSource

    inner: DataSource
    if config.source == "tiingo":
        inner = TiingoDataSource()
    elif config.source == "stooq":
        inner = StooqDataSource()
    else:
        raise ValueError(f"unknown source {config.source!r}")
    return CachingDataSource(inner, config.cache_dir)
