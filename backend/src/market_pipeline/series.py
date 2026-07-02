"""Temporal series artifact — assembly, hashing, deterministic serialization.

A series is the Phase 2C product: one file holding a whole rolling
history. Invariant per-star metadata (ticker/name/sector/cap_tier) lives
ONCE in a `universe` block; each frame carries only what changes
(positions, degree, role, edges, summary). Edges are index pairs into
the universe ticker order, keeping the file compact.

Determinism contract (same as snapshots): sorted keys, rounded floats,
`created_at` kept OUTSIDE the hashed content.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from market_pipeline import __version__
from market_pipeline.config import SERIES_SCHEMA_VERSION, TemporalConfig
from market_pipeline.snapshot import _canonical_json, _round_floats
from market_pipeline.universe import Stock


@dataclass
class FrameData:
    """One time-window's rendered structure (positions already aligned/scaled)."""

    window_end: str
    positions: list[list[float]]          # indexed by universe ticker order
    degree: list[int]
    role: list[str]
    edges: list[tuple[int, int, float]]   # (i, j, weight) indices into universe
    summary: dict


@dataclass
class SeriesResult:
    path: Path
    content_hash: str
    n_frames: int
    n_stars: int

    def describe(self) -> str:
        return (
            f"series: {self.n_frames} frames x {self.n_stars} stars -> {self.path.name}"
        )


def build_series_artifact(
    config: TemporalConfig,
    tickers: list[str],
    stock_by_ticker: dict[str, Stock],
    frames: list[FrameData],
    bookmarks: list[dict],
) -> dict:
    """Assemble the series artifact dict (hashed content + content_hash)."""
    decimals = config.artifact_float_decimals

    universe = {
        "tickers": tickers,
        "names": [stock_by_ticker[t].name for t in tickers],
        "sectors": [stock_by_ticker[t].sector for t in tickers],
        "cap_tiers": [stock_by_ticker[t].cap_tier for t in tickers],
    }

    frame_records = [
        {
            "window_end": f.window_end,
            "positions": [list(p) for p in f.positions],
            "degree": list(f.degree),
            "role": list(f.role),
            "edges": [[i, j, w] for (i, j, w) in f.edges],
            "summary": f.summary,
        }
        for f in frames
    ]

    content = {
        "schema_version": SERIES_SCHEMA_VERSION,
        "pipeline_version": __version__,
        "config": config.hashable_dict(),
        "universe": universe,
        "frames": frame_records,
        "bookmarks": bookmarks,
    }
    content = _round_floats(content, decimals)

    content_hash = hashlib.sha256(_canonical_json(content).encode("utf-8")).hexdigest()
    return {**content, "content_hash": content_hash}


def write_series(artifact: dict, series_dir: Path) -> SeriesResult:
    """Serialize deterministically; `created_at` appended OUTSIDE the hash."""
    import json

    cfg = artifact["config"]
    short_hash = artifact["content_hash"][:12]
    name = f"series-{cfg['range_start']}-{cfg['range_end']}-{short_hash}.json"
    path = series_dir / name

    on_disk = dict(artifact)
    on_disk["created_at"] = datetime.now(UTC).isoformat()

    series_dir.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(on_disk, sort_keys=True, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return SeriesResult(
        path=path,
        content_hash=artifact["content_hash"],
        n_frames=len(artifact["frames"]),
        n_stars=len(artifact["universe"]["tickers"]),
    )


def verify_series(path: Path) -> bool:
    """Re-hash a series' content and compare to its embedded hash."""
    import json

    payload = json.loads(path.read_text(encoding="utf-8"))
    claimed = payload.pop("content_hash")
    payload.pop("created_at", None)
    actual = hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()
    return actual == claimed
