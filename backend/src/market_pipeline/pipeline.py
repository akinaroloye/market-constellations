"""Pipeline orchestration — wire every stage together, collect diagnostics.

This is the only module that knows the stage order. Each stage's
diagnostic report is collected so a failed or suspicious run explains
itself without a debugger.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from market_pipeline.config import PipelineConfig
from market_pipeline.correlation import CorrelationSummary, ledoit_wolf_correlation
from market_pipeline.datasources import CachingDataSource, StooqDataSource, TiingoDataSource
from market_pipeline.datasources.base import DataSource
from market_pipeline.distance import mantegna_distance
from market_pipeline.embedding import EmbeddingDiagnostics, embed_distances
from market_pipeline.ingestion import IngestionReport, build_price_panel
from market_pipeline.mst import MSTDiagnostics, classify_nodes, extract_mst
from market_pipeline.returns import ReturnsSummary, compute_log_returns, summarize_returns
from market_pipeline.snapshot import SnapshotResult, build_snapshot, write_snapshot
from market_pipeline.universe import describe_universe, load_universe


@dataclass
class PipelineRun:
    """Everything one run produced: the artifact plus every diagnostic."""

    result: SnapshotResult
    universe_summary: str
    cache_summary: str
    ingestion: IngestionReport
    returns: ReturnsSummary
    correlation: CorrelationSummary
    embedding: EmbeddingDiagnostics
    mst: MSTDiagnostics

    def describe(self) -> str:
        return "\n".join(
            [
                self.universe_summary,
                self.cache_summary,
                self.ingestion.describe(),
                self.returns.describe(),
                self.correlation.describe(),
                self.embedding.describe(),
                self.mst.describe(),
                self.result.describe(),
                f"content hash: {self.result.content_hash}",
            ]
        )


def make_source(config: PipelineConfig) -> CachingDataSource:
    inner: DataSource
    if config.source == "stooq":
        inner = StooqDataSource()
    elif config.source == "tiingo":
        inner = TiingoDataSource()
    else:
        raise ValueError(f"unknown source {config.source!r}; expected 'stooq' or 'tiingo'")
    return CachingDataSource(inner, config.cache_dir)


def run_pipeline(config: PipelineConfig, source: CachingDataSource | None = None) -> PipelineRun:
    """Execute the full Phase 2A pipeline and write the snapshot artifact."""
    stocks = load_universe(config.universe_path)
    src = source if source is not None else make_source(config)

    panel, ingestion_report = build_price_panel(
        stocks=stocks,
        source=src,
        window_end=date.fromisoformat(config.window_end),
        window_days=config.window_days,
        max_missing_fraction=config.max_missing_fraction,
    )

    returns = compute_log_returns(panel)
    returns_summary = summarize_returns(returns)

    correlation, correlation_summary = ledoit_wolf_correlation(returns)
    distance = mantegna_distance(correlation)

    # Embedding and MST both consume the distance matrix independently.
    # MST is RNG-free, so extracting it cannot perturb the embedding.
    positions, embedding_diagnostics = embed_distances(
        distance,
        dimensions=config.embedding_dimensions,
        seed=config.embedding_seed,
        n_init=config.embedding_n_init,
        target_rms_radius=config.target_rms_radius,
    )
    edges, mst_diagnostics = extract_mst(distance)
    node_structure = classify_nodes(edges, list(positions.index))

    included = [s for s in stocks if s.ticker in set(positions.index)]
    artifact = build_snapshot(
        config=config,
        stocks=included,
        positions=positions,
        returns=returns,
        ingestion_report=ingestion_report,
        correlation_summary=correlation_summary,
        embedding_diagnostics=embedding_diagnostics,
        edges=edges,
        node_structure=node_structure,
    )
    result = write_snapshot(artifact, config.artifacts_dir)

    return PipelineRun(
        result=result,
        universe_summary=describe_universe(stocks),
        cache_summary=src.describe() if isinstance(src, CachingDataSource) else "cache: n/a",
        ingestion=ingestion_report,
        returns=returns_summary,
        correlation=correlation_summary,
        embedding=embedding_diagnostics,
        mst=mst_diagnostics,
    )
