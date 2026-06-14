"""Snapshot artifact — assembly, content hashing, deterministic serialization.

The artifact is the pipeline's product: a JSON file in which every
coordinate is traceable back to real prices through a content hash, a
config block, and input hashes.

Determinism contract: same cached prices + same config = byte-identical
artifact. Enforced by sorted tickers, sorted JSON keys, fixed float
rounding, and keeping `created_at` OUTSIDE the hashed content.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd

from market_pipeline import __version__
from market_pipeline.config import SCHEMA_VERSION, PipelineConfig
from market_pipeline.correlation import CorrelationSummary
from market_pipeline.embedding import EmbeddingDiagnostics
from market_pipeline.ingestion import IngestionReport
from market_pipeline.mst import MSTEdge, NodeStructure
from market_pipeline.universe import Stock


@dataclass
class SnapshotResult:
    path: Path
    content_hash: str
    n_stars: int

    def describe(self) -> str:
        return f"snapshot: {self.n_stars} stars -> {self.path.name}"


def _round_floats(value, decimals: int):
    """Recursively round all floats — serialized precision is part of the
    determinism contract, not a display choice."""
    if isinstance(value, float):
        return round(value, decimals)
    if isinstance(value, dict):
        return {k: _round_floats(v, decimals) for k, v in value.items()}
    if isinstance(value, list):
        return [_round_floats(v, decimals) for v in value]
    return value


def _canonical_json(payload: dict) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def hash_returns_panel(returns: pd.DataFrame, decimals: int = 12) -> str:
    """Stable hash of the returns panel — the pipeline's true input."""
    body = {
        "dates": [d.date().isoformat() for d in returns.index],
        "tickers": list(returns.columns),
        "values": _round_floats(
            [list(map(float, row)) for row in returns.to_numpy()], decimals
        ),
    }
    return hashlib.sha256(_canonical_json(body).encode("utf-8")).hexdigest()


def hash_universe(stocks: list[Stock]) -> str:
    ordered = sorted(stocks, key=lambda s: s.ticker)
    body = [[s.ticker, s.name, s.sector, s.cap_tier] for s in ordered]
    return hashlib.sha256(_canonical_json({"universe": body}).encode("utf-8")).hexdigest()


def build_snapshot(
    config: PipelineConfig,
    stocks: list[Stock],
    positions: pd.DataFrame,
    returns: pd.DataFrame,
    ingestion_report: IngestionReport,
    correlation_summary: CorrelationSummary,
    embedding_diagnostics: EmbeddingDiagnostics,
    edges: list[MSTEdge],
    node_structure: dict[str, NodeStructure],
) -> dict:
    """Assemble the artifact dict (hashed content + content_hash field)."""
    by_ticker = {s.ticker: s for s in stocks}
    decimals = config.artifact_float_decimals

    stars = []
    for ticker in sorted(positions.index):
        stock = by_ticker[ticker]
        row = positions.loc[ticker]
        structure = node_structure[ticker]
        stars.append(
            {
                "ticker": ticker,
                "name": stock.name,
                "sector": stock.sector,
                "cap_tier": stock.cap_tier,
                "position": {
                    "x": float(row["x"]),
                    "y": float(row["y"]),
                    "z": float(row["z"]),
                },
                "degree": structure.degree,
                "role": structure.role,
            }
        )

    # Edges arrive canonically sorted from extract_mst; preserve that order.
    edge_records = [{"a": e.a, "b": e.b, "weight": float(e.weight)} for e in edges]

    content = {
        "schema_version": SCHEMA_VERSION,
        "pipeline_version": __version__,
        "config": config.hashable_dict(),
        "inputs": {
            "universe_hash": hash_universe(stocks),
            "returns_panel_hash": hash_returns_panel(returns),
            "panel_start": ingestion_report.panel_start,
            "panel_end": ingestion_report.panel_end,
            "excluded_tickers": sorted(
                {record.ticker for record in ingestion_report.excluded}
            ),
        },
        "summary": {
            "n_stars": len(stars),
            "n_observations": correlation_summary.n_observations,
            "mean_pairwise_correlation": correlation_summary.mean_pairwise,
            "median_pairwise_correlation": correlation_summary.median_pairwise,
            "shrinkage_alpha": correlation_summary.shrinkage_alpha,
            "embedding_stress_1": embedding_diagnostics.stress_1,
            "n_edges": len(edge_records),
        },
        "stars": stars,
        "edges": edge_records,
    }
    content = _round_floats(content, decimals)

    content_hash = hashlib.sha256(_canonical_json(content).encode("utf-8")).hexdigest()
    return {**content, "content_hash": content_hash}


def write_snapshot(artifact: dict, artifacts_dir: Path) -> SnapshotResult:
    """Serialize deterministically; `created_at` is appended OUTSIDE the hash."""
    window_end = artifact["config"]["window_end"]
    short_hash = artifact["content_hash"][:12]
    path = artifacts_dir / f"snapshot-{window_end}-{short_hash}.json"

    on_disk = dict(artifact)
    on_disk["created_at"] = datetime.now(UTC).isoformat()

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(on_disk, sort_keys=True, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    return SnapshotResult(
        path=path, content_hash=artifact["content_hash"], n_stars=artifact["summary"]["n_stars"]
    )


def verify_snapshot(path: Path) -> bool:
    """Re-hash a snapshot's content and compare to its embedded hash."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    claimed = payload.pop("content_hash")
    payload.pop("created_at", None)
    actual = hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()
    return actual == claimed
