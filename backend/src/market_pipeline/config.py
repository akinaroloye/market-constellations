"""Pipeline configuration — every knob in one place.

A PipelineConfig fully determines a snapshot given a data cache:
same config + same cached prices = byte-identical artifact.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

# Repository-relative defaults (backend/ is the package root's parent).
_BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent

DEFAULT_UNIVERSE_PATH = _BACKEND_ROOT / "data" / "universe.csv"
DEFAULT_CACHE_DIR = _BACKEND_ROOT / "data" / "cache"
DEFAULT_ARTIFACTS_DIR = _BACKEND_ROOT / "artifacts" / "snapshots"

SCHEMA_VERSION = "2b.2"


@dataclass(frozen=True)
class PipelineConfig:
    """Immutable configuration for one snapshot build."""

    # Window: the snapshot covers `window_days` trading-day RETURNS ending
    # at the last completed trading day on or before `window_end` (ISO date).
    window_end: str
    window_days: int = 90

    # Data source: "tiingo" (TIINGO_API_KEY env var) or "stooq".
    # Tiingo is the default: Stooq now blocks programmatic clients behind a
    # browser-verification challenge, so the keyless path is no longer viable.
    source: str = "tiingo"

    # Ingestion: tickers missing more than this fraction of observations
    # in the window are excluded (recorded, never patched).
    max_missing_fraction: float = 0.05

    # Embedding.
    embedding_dimensions: int = 3
    embedding_seed: int = 42
    embedding_n_init: int = 8
    # Final RMS radius in frontend world units (matches Phase 1 scale).
    target_rms_radius: float = 40.0

    # Float precision for serialized artifact values.
    artifact_float_decimals: int = 6

    # Paths.
    universe_path: Path = field(default=DEFAULT_UNIVERSE_PATH)
    cache_dir: Path = field(default=DEFAULT_CACHE_DIR)
    artifacts_dir: Path = field(default=DEFAULT_ARTIFACTS_DIR)

    def hashable_dict(self) -> dict:
        """The config fields that participate in artifact identity.

        Paths are excluded — where data lives must not change what the
        artifact says.
        """
        return {
            "window_end": self.window_end,
            "window_days": self.window_days,
            "source": self.source,
            "max_missing_fraction": self.max_missing_fraction,
            "embedding_dimensions": self.embedding_dimensions,
            "embedding_seed": self.embedding_seed,
            "embedding_n_init": self.embedding_n_init,
            "target_rms_radius": self.target_rms_radius,
            "artifact_float_decimals": self.artifact_float_decimals,
        }
