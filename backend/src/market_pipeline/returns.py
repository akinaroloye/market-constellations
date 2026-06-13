"""Log returns from an aligned price panel.

r_t = ln(P_t / P_{t-1}) on adjusted closes. Log returns are used because
they are time-additive and the standard input for correlation estimation
in the econophysics literature this pipeline implements.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd


@dataclass
class ReturnsSummary:
    """Diagnostic output for the returns panel."""

    n_days: int
    n_tickers: int
    mean_daily_return: float
    mean_daily_volatility: float
    most_volatile_ticker: str
    most_volatile_value: float
    largest_single_move_ticker: str
    largest_single_move: float

    def describe(self) -> str:
        return (
            f"returns: {self.n_days} days x {self.n_tickers} tickers | "
            f"mean daily return {self.mean_daily_return:+.4%}, "
            f"mean daily vol {self.mean_daily_volatility:.4%} | "
            f"most volatile {self.most_volatile_ticker} ({self.most_volatile_value:.4%}), "
            f"largest single move {self.largest_single_move_ticker} "
            f"({self.largest_single_move:+.2%})"
        )


def compute_log_returns(price_panel: pd.DataFrame) -> pd.DataFrame:
    """Price panel (dates x tickers, no NaNs) -> log-return panel.

    Output has one fewer row than the input. No filling, no winsorizing —
    extreme returns are information, not noise to scrub.
    """
    if price_panel.isna().any().any():
        raise ValueError("price panel contains NaNs; ingestion must produce a dense panel")
    if len(price_panel) < 2:
        raise ValueError(f"need at least 2 price rows to compute returns, got {len(price_panel)}")

    return np.log(price_panel / price_panel.shift(1)).iloc[1:]


def summarize_returns(returns: pd.DataFrame) -> ReturnsSummary:
    """Build the diagnostic summary for a returns panel."""
    vols = returns.std()
    abs_max_per_ticker = returns.abs().max()
    extreme_ticker = abs_max_per_ticker.idxmax()
    # Recover the signed value of the largest absolute move.
    extreme_value = float(
        returns[extreme_ticker].loc[returns[extreme_ticker].abs().idxmax()]
    )

    return ReturnsSummary(
        n_days=len(returns),
        n_tickers=returns.shape[1],
        mean_daily_return=float(returns.mean().mean()),
        mean_daily_volatility=float(vols.mean()),
        most_volatile_ticker=str(vols.idxmax()),
        most_volatile_value=float(vols.max()),
        largest_single_move_ticker=str(extreme_ticker),
        largest_single_move=extreme_value,
    )
