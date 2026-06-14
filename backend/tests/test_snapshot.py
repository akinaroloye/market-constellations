"""Snapshot artifacts — schema, determinism, hashing, end-to-end pipeline.

The byte-identity test is the contract: same inputs + same config must
produce byte-identical artifacts (timestamps excluded by design).
"""

import json
from datetime import date

import pandas as pd
import pytest

from conftest import returns_to_prices
from market_pipeline.config import SCHEMA_VERSION, PipelineConfig
from market_pipeline.correlation import ledoit_wolf_correlation
from market_pipeline.datasources.cache import CachingDataSource
from market_pipeline.distance import mantegna_distance
from market_pipeline.embedding import embed_distances
from market_pipeline.ingestion import build_price_panel
from market_pipeline.mst import classify_nodes, extract_mst
from market_pipeline.pipeline import run_pipeline
from market_pipeline.returns import compute_log_returns
from market_pipeline.snapshot import (
    build_snapshot,
    hash_returns_panel,
    verify_snapshot,
)


class _SyntheticSource:
    """Serves the planted-block price panel as if it were a vendor."""

    name = "synthetic"

    def __init__(self, prices: pd.DataFrame):
        self._prices = prices

    def fetch_daily(self, ticker, start, end):
        series = self._prices[ticker]
        clipped = series[
            (series.index >= pd.Timestamp(start)) & (series.index <= pd.Timestamp(end))
        ]
        return clipped.to_frame("close")


@pytest.fixture
def synthetic_config(block_prices, block_stocks, tmp_path):
    universe_csv = tmp_path / "universe.csv"
    rows = ["ticker,name,sector,cap_tier"]
    rows += [f"{s.ticker},{s.name},{s.sector},{s.cap_tier}" for s in block_stocks]
    universe_csv.write_text("\n".join(rows) + "\n", encoding="utf-8")

    window_end = block_prices.index[-1].date().isoformat()
    return PipelineConfig(
        window_end=window_end,
        window_days=90,
        source="stooq",  # never used: a synthetic source is injected
        universe_path=universe_csv,
        cache_dir=tmp_path / "cache",
        artifacts_dir=tmp_path / "artifacts",
    )


def _make_source(block_prices, tmp_path):
    return CachingDataSource(_SyntheticSource(block_prices), tmp_path / "cache")


class TestEndToEndPipeline:
    def test_full_run_produces_verified_artifact(self, synthetic_config, block_prices, tmp_path):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        assert run.result.path.exists()
        assert run.result.n_stars == 15
        assert verify_snapshot(run.result.path)

    def test_diagnostics_describe_every_stage(self, synthetic_config, block_prices, tmp_path):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        text = run.describe()
        for fragment in ("universe:", "cache[", "ingestion:", "returns:",
                         "correlation[", "embedding:", "mst:", "snapshot:", "content hash:"):
            assert fragment in text, f"missing diagnostic section {fragment!r}"

    def test_artifact_schema_complete(self, synthetic_config, block_prices, tmp_path):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        payload = json.loads(run.result.path.read_text(encoding="utf-8"))

        assert payload["schema_version"] == SCHEMA_VERSION
        assert payload["config"]["window_days"] == 90
        assert payload["inputs"]["returns_panel_hash"]
        assert payload["summary"]["n_stars"] == 15
        assert 0.0 < payload["summary"]["shrinkage_alpha"] <= 1.0
        assert payload["summary"]["embedding_stress_1"] > 0.0

        star = payload["stars"][0]
        assert set(star) == {
            "ticker", "name", "sector", "cap_tier", "position", "degree", "role",
        }
        assert set(star["position"]) == {"x", "y", "z"}
        assert star["role"] in {"hub", "bridge", "peripheral", "normal"}
        assert isinstance(star["degree"], int)

    def test_star_degrees_sum_to_twice_edge_count(self, synthetic_config, block_prices, tmp_path):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        payload = json.loads(run.result.path.read_text(encoding="utf-8"))
        total = sum(s["degree"] for s in payload["stars"])
        assert total == 2 * len(payload["edges"])

    def test_artifact_edges_well_formed(self, synthetic_config, block_prices, tmp_path):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        payload = json.loads(run.result.path.read_text(encoding="utf-8"))

        edges = payload["edges"]
        assert len(edges) == payload["summary"]["n_stars"] - 1  # tree: N-1 edges
        assert payload["summary"]["n_edges"] == len(edges)

        tickers = {s["ticker"] for s in payload["stars"]}
        for edge in edges:
            assert set(edge) == {"a", "b", "weight"}
            assert edge["a"] in tickers and edge["b"] in tickers
            assert edge["a"] < edge["b"]
            assert edge["weight"] > 0

        # Every node touched by at least one edge (spanning tree).
        touched = {e["a"] for e in edges} | {e["b"] for e in edges}
        assert touched == tickers

    def test_stars_sorted_by_ticker(self, synthetic_config, block_prices, tmp_path):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        payload = json.loads(run.result.path.read_text(encoding="utf-8"))
        tickers = [s["ticker"] for s in payload["stars"]]
        assert tickers == sorted(tickers)


class TestDeterminism:
    def test_two_runs_byte_identical_except_timestamp(
        self, synthetic_config, block_prices, tmp_path
    ):
        first = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        second = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))

        a = json.loads(first.result.path.read_text(encoding="utf-8"))
        b = json.loads(second.result.path.read_text(encoding="utf-8"))
        a.pop("created_at")
        b.pop("created_at")
        assert a == b
        assert first.result.content_hash == second.result.content_hash

    def test_config_change_changes_hash(self, synthetic_config, block_prices, tmp_path):
        from dataclasses import replace

        first = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        changed = replace(synthetic_config, embedding_seed=7)
        second = run_pipeline(changed, source=_make_source(block_prices, tmp_path))
        assert first.result.content_hash != second.result.content_hash

    def test_filename_contains_window_end_and_hash(
        self, synthetic_config, block_prices, tmp_path
    ):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        assert run.result.path.name == (
            f"snapshot-{synthetic_config.window_end}-{run.result.content_hash[:12]}.json"
        )


class TestHashing:
    def test_returns_hash_stable(self, block_returns):
        assert hash_returns_panel(block_returns) == hash_returns_panel(block_returns)

    def test_returns_hash_sensitive_to_values(self, block_returns):
        perturbed = block_returns.copy()
        perturbed.iloc[0, 0] += 1e-6
        assert hash_returns_panel(block_returns) != hash_returns_panel(perturbed)

    def test_tampered_artifact_fails_verification(
        self, synthetic_config, block_prices, tmp_path
    ):
        run = run_pipeline(synthetic_config, source=_make_source(block_prices, tmp_path))
        payload = json.loads(run.result.path.read_text(encoding="utf-8"))
        payload["stars"][0]["position"]["x"] += 1.0
        run.result.path.write_text(json.dumps(payload), encoding="utf-8")
        assert not verify_snapshot(run.result.path)


class TestBuildSnapshotUnit:
    def test_positions_rounded_to_configured_decimals(
        self, block_returns, block_stocks, synthetic_config
    ):
        corr, corr_summary = ledoit_wolf_correlation(block_returns)
        distance = mantegna_distance(corr)
        positions, emb_diag = embed_distances(distance)
        edges, _ = extract_mst(distance)
        node_structure = classify_nodes(edges, list(positions.index))

        source = _SyntheticSource(returns_to_prices(block_returns))
        panel, report = build_price_panel(
            block_stocks, source, date.fromisoformat(synthetic_config.window_end), 90, 0.05
        )
        returns = compute_log_returns(panel)

        artifact = build_snapshot(
            config=synthetic_config,
            stocks=block_stocks,
            positions=positions,
            returns=returns,
            ingestion_report=report,
            correlation_summary=corr_summary,
            embedding_diagnostics=emb_diag,
            edges=edges,
            node_structure=node_structure,
        )
        x = artifact["stars"][0]["position"]["x"]
        assert x == round(x, synthetic_config.artifact_float_decimals)
