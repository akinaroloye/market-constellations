# Market Pipeline, backend

Transforms historical stock prices into deterministic 3D galaxy artifacts for the Market Constellations frontend.

```
prices -> log returns -> Ledoit-Wolf shrunk correlation -> Mantegna distance
       -> SMACOF 3D embedding -> minimum spanning tree -> content-hashed artifact
```

Rolled weekly across time and aligned with orthogonal Procrustes analysis, the same pipeline also produces a temporal replay series. See [docs/architecture.md](../docs/architecture.md) for full diagrams and the reasoning behind each stage.

The pipeline's product is a file, not an API: versioned JSON artifacts in `artifacts/snapshots/` and `artifacts/series/` in which every star coordinate is traceable, through a content hash, a config block, and input hashes, back to real market prices. The frontend reads these files directly. There is no server.

---

## Quick start

```bash
cd backend
python -m venv .venv
.venv/Scripts/pip install -e ".[dev]"     # Windows
# .venv/bin/pip install -e ".[dev]"       # macOS or Linux

# Requires a free Tiingo API key: https://www.tiingo.com
setx TIINGO_API_KEY "your-token"          # then restart the terminal

# Build a single snapshot
.venv/Scripts/python -m market_pipeline.cli build-snapshot --window-end 2026-06-12

# Build the full weekly replay series (2019 to present)
.venv/Scripts/python -m market_pipeline.cli build-series --range-start 2019-01-01 --range-end 2026-06-12

# Verify any artifact's integrity
.venv/Scripts/python -m market_pipeline.cli verify artifacts/snapshots/snapshot-....json
.venv/Scripts/python -m market_pipeline.cli verify-series artifacts/series/series-....json

# Run tests and lint
.venv/Scripts/python -m pytest tests/
.venv/Scripts/python -m ruff check src tests scripts
```

Every build prints a full diagnostic report, ingestion exclusions, returns statistics, shrinkage intensity, embedding stress, alignment residuals, so a bad run explains itself without a debugger.

---

## Pipeline stages and statistical decisions

Each stage is one module with one responsibility and one diagnostic report. Every statistical decision below is deliberate and documented.

### 1. Universe (`universe.py`, `data/universe.csv`)

124 curated large and mid cap US names across 10 sectors. The universe is configuration, not data: it is committed, reviewed, and never user supplied.

### 2. Data sources (`datasources/`)

A `DataSource` protocol with swappable adapters behind a Parquet cache.

| Source | Key | Adjustment | Role |
|---|---|---|---|
| Tiingo | `TIINGO_API_KEY`, free | splits and dividends | default, fully adjusted, legitimate API |
| Stooq | none | splits only | retained in code but currently non-functional: Stooq serves a browser verification challenge to programmatic clients, and the adapter detects and reports this explicitly rather than attempting to circumvent it |

The cache (`data/cache/`) is the reproducibility layer: each ticker is fetched once, then the pipeline is re-runnable offline against byte-identical inputs.

Tiingo's free tier caps hourly request volume, so a full universe fetch may take more than one pass. Two resumable backfill scripts fetch what the hourly budget allows, stop cleanly at the first rate limit response instead of burning budget on requests that will fail, and pick up where they left off on the next run.

```bash
.venv/Scripts/python scripts/backfill_cache.py 2026-06-12        # single window
.venv/Scripts/python scripts/backfill_series.py 2019-01-01 2026-06-12   # full series range
```

An `LSEGDataSource` adapter is designed but not built. The protocol is the seam: it would map RIC symbology (`AAPL.O`, `JPM.N`) to universe tickers and Refinitiv Data Platform pricing fields to the same normalized schema every other adapter already produces, so nothing downstream would need to change.

### 3. Ingestion (`ingestion.py`)

Aligned on the intersection of trading days. Prices are never forward filled, since filling manufactures zero returns and silently deflates correlation estimates. A ticker missing more than 5 percent of observations is excluded and named in the report.

### 4. Returns (`returns.py`)

Log returns, `r_t = ln(P_t / P_t-1)`, on adjusted closes. No winsorizing: extreme returns are information, not noise to remove.

### 5. Correlation (`correlation.py`)

Ledoit-Wolf shrinkage over plain Pearson correlation. With around 120 assets and 90 observations, the sample matrix is not guaranteed to be full rank and its off-diagonal entries are mostly estimation noise. Ledoit-Wolf shrinks toward a structured target with an analytically optimal intensity:

```
Sigma_hat = (1 - alpha) * S + alpha * F
```

The estimated alpha is published in every artifact. The plain sample estimator is retained for comparison and tests.

### 6. Distance (`distance.py`)

Mantegna distance (Mantegna, 1999): `d = sqrt(2 * (1 - rho))`. A proper metric on correlation structure, which is what licenses treating the market as geometry at all. Perfect correlation maps to distance zero, zero correlation to `sqrt(2)`, perfect anti-correlation to distance two.

### 7. Embedding (`embedding.py`)

SMACOF stress majorization of the full distance matrix into 3D, not a spanning subgraph, so global structure is preserved. The achieved Kruskal stress-1 is published in every artifact; an embedding that will not disclose its own distortion is a visual shortcut.

SMACOF solutions are arbitrary up to rotation, reflection, and translation, so a canonical orientation step makes single-window output deterministic: center at the origin, rotate onto principal axes, fix reflection signs deterministically, then scale to a fixed RMS radius.

### 8. Minimum spanning tree and structural roles (`mst.py`)

Extracted from the true distance matrix, never from the lossy 3D coordinates, so the constellation edges reflect real correlation structure rather than an artifact of the embedding. Each node is classified by its role in the tree: `hub` (high degree, a structural connector), `bridge` (incident to one of the longest, weakest edges holding two clusters together), `peripheral` (a leaf), or `normal`.

### 9. Temporal alignment (`alignment.py`, `temporal.py`)

Rolls the pipeline weekly across a date range. Each window's embedding is warm started from the previous window's solution, then the whole sequence is aligned with chained orthogonal Procrustes analysis, rotation and reflection only, scale deliberately excluded so real contraction during a crisis stays visible. See [docs/architecture.md](../docs/architecture.md) for the full explanation and the measured before and after alignment residuals.

### 10. Artifacts (`snapshot.py`, `series.py`)

Determinism contract: the same cached prices and the same configuration produce a byte-identical artifact. Enforced by sorted tickers, sorted JSON keys, floats rounded to a fixed precision, and a `created_at` timestamp kept outside the hashed content. `cli.py verify` and `verify-series` re-hash any artifact and check it against its own embedded content hash.

Single snapshot shape:

```json
{
  "schema_version": "2b.2",
  "config": { "window_end": "...", "window_days": 90, "source": "tiingo" },
  "inputs": { "universe_hash": "...", "returns_panel_hash": "...", "excluded_tickers": [] },
  "summary": { "n_stars": 124, "mean_pairwise_correlation": 0.0,
               "shrinkage_alpha": 0.0, "embedding_stress_1": 0.0, "n_edges": 123 },
  "stars": [ { "ticker": "...", "name": "...", "sector": "...", "cap_tier": "...",
               "position": { "x": 0, "y": 0, "z": 0 }, "degree": 0, "role": "hub" } ],
  "edges": [ { "a": "...", "b": "...", "weight": 0.0 } ],
  "content_hash": "..."
}
```

Series artifact shape (invariant metadata stored once, per-frame data kept minimal):

```json
{
  "schema_version": "2c.1",
  "config": { "range_start": "2019-01-01", "range_end": "2026-06-12", "cadence": "weekly" },
  "universe": { "tickers": [], "names": [], "sectors": [], "cap_tiers": [] },
  "frames": [ { "window_end": "...", "positions": [], "degree": [], "role": [],
                "edges": [], "summary": {} } ],
  "bookmarks": [ { "id": "covid-2020", "label": "COVID Crash", "date": "2020-03-20" } ],
  "content_hash": "..."
}
```

---

## Testing

166 tests, no live network in any test. Parsers run against saved real-shape payloads, ingestion against crafted gappy fixtures, and the statistical stages against synthetic panels with planted ground truth: block-correlation return panels whose true structure is known in advance, and planted 3D point configurations whose distances must embed back to the original configuration (Procrustes disparity under 0.01). The alignment module is tested directly against its central claim, that aligning a sequence of frames reduces total frame-to-frame displacement by an order of magnitude compared to the same sequence unaligned. These tests exist specifically to catch decorative or placeholder mathematics.

---

## Out of scope

There is deliberately no FastAPI server here. The pipeline's output is a static, versioned artifact by design, which keeps the whole project deployable without a backend process and keeps the determinism contract simple to reason about. A curated 2008 crisis replay, which requires handling delisted and renamed tickers, is the next planned addition on top of the existing temporal engine.
