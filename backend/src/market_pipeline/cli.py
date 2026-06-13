"""Command-line entry point.

    python -m market_pipeline.cli build-snapshot --window-end 2026-06-12
    python -m market_pipeline.cli verify artifacts/snapshots/snapshot-....json

`build-snapshot` prints every stage's diagnostic report; a bad run
should explain itself here, not in a debugger.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from market_pipeline.config import PipelineConfig
from market_pipeline.pipeline import run_pipeline
from market_pipeline.snapshot import verify_snapshot


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="market_pipeline")
    sub = parser.add_subparsers(dest="command", required=True)

    build = sub.add_parser("build-snapshot", help="run the full pipeline, write an artifact")
    build.add_argument("--window-end", required=True, help="ISO date, e.g. 2026-06-12")
    build.add_argument("--window-days", type=int, default=90)
    build.add_argument("--source", choices=["stooq", "tiingo"], default="tiingo")
    build.add_argument("--seed", type=int, default=42)

    verify = sub.add_parser("verify", help="re-hash a snapshot and check its content_hash")
    verify.add_argument("path", type=Path)

    args = parser.parse_args(argv)

    if args.command == "build-snapshot":
        config = PipelineConfig(
            window_end=args.window_end,
            window_days=args.window_days,
            source=args.source,
            embedding_seed=args.seed,
        )
        run = run_pipeline(config)
        print(run.describe())
        return 0

    if args.command == "verify":
        if verify_snapshot(args.path):
            print(f"OK: {args.path.name} content hash verified")
            return 0
        print(f"FAIL: {args.path.name} content does not match its hash")
        return 1

    return 2


if __name__ == "__main__":
    sys.exit(main())
