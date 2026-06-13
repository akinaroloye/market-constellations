"""Shared synthetic fixtures with KNOWN ground truth.

The block-correlation generator is the backbone of the math tests: it
produces return panels whose true correlation structure is planted, so
every pipeline stage can be checked against what the answer should be
rather than against itself.
"""

import numpy as np
import pandas as pd
import pytest

from market_pipeline.universe import Stock


def make_block_returns(
    n_days: int = 250,
    block_sizes: tuple[int, ...] = (5, 5, 5),
    rho_within: float = 0.7,
    rho_across: float = 0.05,
    daily_vol: float = 0.015,
    seed: int = 7,
) -> pd.DataFrame:
    """Gaussian return panel with planted block-correlation structure.

    Tickers are A00, A01, ... B00, ... one letter prefix per block.
    The true correlation is rho_within inside a block and rho_across
    between blocks.
    """
    n_assets = sum(block_sizes)
    target = np.full((n_assets, n_assets), rho_across)
    offset = 0
    for size in block_sizes:
        target[offset : offset + size, offset : offset + size] = rho_within
        offset += size
    np.fill_diagonal(target, 1.0)

    rng = np.random.default_rng(seed)
    chol = np.linalg.cholesky(target)
    raw = rng.standard_normal((n_days, n_assets))
    returns = (raw @ chol.T) * daily_vol

    tickers = []
    for block_index, size in enumerate(block_sizes):
        prefix = chr(ord("A") + block_index)
        tickers.extend(f"{prefix}{i:02d}" for i in range(size))

    dates = pd.bdate_range("2025-01-02", periods=n_days, name="date")
    return pd.DataFrame(returns, index=dates, columns=tickers)


def returns_to_prices(returns: pd.DataFrame, initial_price: float = 100.0) -> pd.DataFrame:
    """Integrate log returns into a price panel (one extra leading row)."""
    log_prices = returns.cumsum()
    first_row = pd.DataFrame(
        np.zeros((1, returns.shape[1])),
        index=pd.DatetimeIndex([returns.index[0] - pd.Timedelta(days=1)], name="date"),
        columns=returns.columns,
    )
    log_prices = pd.concat([first_row, log_prices])
    return initial_price * np.exp(log_prices)


@pytest.fixture
def block_returns() -> pd.DataFrame:
    """Default planted panel: 3 blocks of 5, rho 0.7 within / 0.05 across."""
    return make_block_returns()


@pytest.fixture
def block_prices(block_returns) -> pd.DataFrame:
    return returns_to_prices(block_returns)


@pytest.fixture
def block_stocks(block_returns) -> list[Stock]:
    """Stock metadata matching the synthetic tickers (sector = block)."""
    sectors = {"A": "technology", "B": "finance", "C": "energy"}
    return [
        Stock(ticker=t, name=f"Synthetic {t}", sector=sectors[t[0]], cap_tier="mid")
        for t in block_returns.columns
    ]
