# Market Pipeline — Phase 2A Backend

Transforms historical stock prices into deterministic 3D galaxy snapshots for the Market Constellations frontend.

```
prices → log returns → Ledoit-Wolf shrunk correlation
       → Mantegna distance → SMACOF 3D embedding → snapshot artifact
```

The pipeline's product is a **file, not an API**: a versioned JSON artifact in `artifacts/snapshots/` in which every star coordinate is traceable — through a content hash, a config block, and input hashes — back to real market prices.

---

## Quick Start

```bash
cd backend
python -m venv .venv
.venv/Scripts/pip install -e ".[dev]"     # Windows
# .venv/bin/pip install -e ".[dev]"       # macOS/Linux

# Build a snapshot (requires a free Tiingo API key: https://www.tiingo.com)
# setx TIINGO_API_KEY "your-token"   (then restart the terminal)
.venv/Scripts/python -m market_pipeline.cli build-snapshot --window-end 2026-06-12

# Verify any snapshot's integrity
.venv/Scripts/python -m market_pipeline.cli verify artifacts/snapshots/snapshot-....json

# Run tests / lint
.venv/Scripts/python -m pytest tests/
.venv/Scripts/python -m ruff check src tests
```

Every build prints a full diagnostic report — ingestion exclusions, returns statistics, shrinkage intensity, embedding stress — so a bad run explains itself without a debugger.

---

## Pipeline Stages & Statistical Decisions

Each stage is one module, one responsibility, one diagnostic report. Every statistical decision below is deliberate and defended.

### 1. Universe (`universe.py`, `data/universe.csv`)

~124 curated large/mid-cap US names across 10 sectors. The universe is **configuration, not data** — committed, reviewed, never user-supplied. The frontend's original 50 tickers are a strict subset (enforced by test).

### 2. Data sources (`datasources/`)

A `DataSource` protocol with swappable adapters behind a Parquet cache:

| Source | Key | Adjustment | Role |
|---|---|---|---|
| Tiingo | `TIINGO_API_KEY` (free) | splits + dividends | **default** — fully adjusted, legitimate API |
| Stooq | none | splits (dividends not guaranteed) | retained but currently non-functional: Stooq serves a browser-verification challenge to programmatic clients. The adapter detects this and reports it explicitly. |

The original plan defaulted to Stooq for zero-key reproducibility; reality intervened (the bot wall) and the pipeline switched to Tiingo rather than scraping around the challenge — circumventing bot protection is not a credibility story worth telling.

The cache (`data/cache/`) is the reproducibility layer: each ticker is fetched once, then the pipeline is re-runnable offline against byte-identical inputs.

**Rate limits:** Tiingo's free tier caps hourly request volume, so the first full-universe fetch may not complete in one pass. Use the resumable backfill — it fetches what the budget allows, stops at the first 429 instead of burning budget on doomed requests, and picks up where it left off on re-run:

```bash
.venv/Scripts/python scripts/backfill_cache.py 2026-06-12
# re-run until it prints BACKFILL COMPLETE, then build-snapshot
# (build hits the cache only — zero network)
```

**LSEG/Refinitiv adapter (designed, not built):** the protocol is the seam. An `LSEGDataSource` would map RIC symbology (`AAPL.O`, `JPM.N`) to universe tickers and the Refinitiv Data Platform's daily pricing fields (`TR.PriceClose` adjusted series) to the normalized `close` schema. Nothing downstream would change.

### 3. Ingestion (`ingestion.py`)

- Aligned on the **intersection of trading days**. Prices are never forward-filled — filling manufactures zero returns and silently deflates correlations.
- A ticker missing **>5%** of observations is **excluded and reported by name**. Exclusions are data, not embarrassments.
- Needs `window_days + 1` aligned prices; fetches a 2× calendar buffer to survive weekends and holidays.

### 4. Returns (`returns.py`)

Log returns, `r_t = ln(P_t / P_{t-1})`, on adjusted closes. Time-additive and the standard input in the literature this pipeline implements. No winsorizing — extreme returns are information.

### 5. Correlation (`correlation.py`)

**Ledoit-Wolf shrinkage** over plain Pearson. With ~120 assets and 90 observations, N > T: the sample correlation matrix is not even full rank and its off-diagonals are mostly estimation noise. LW shrinks toward a structured target with analytically optimal intensity:

```
Σ̂ = (1 − α)·S + α·F
```

The estimated **α is published in every snapshot** — the receipt that estimation error was taken seriously (α near 1 would mean the data carried almost no signal). The sample estimator is retained for comparison and tests.

### 6. Distance (`distance.py`)

Mantegna (1999): `d = √(2(1 − ρ))`. A proper metric on correlation structure — this is what licenses treating the market as geometry. ρ=1 → 0, ρ=0 → √2, ρ=−1 → 2.

### 7. Embedding (`embedding.py`)

**SMACOF stress majorization** of the **full** distance matrix into 3D (not a spanning subgraph — global structure is preserved). The achieved **Kruskal stress-1 is published in every snapshot**; an embedding that won't disclose its own distortion is a visual shortcut.

SMACOF solutions are arbitrary up to rotation/reflection/translation, so a **canonical orientation** makes output deterministic: center at origin → rotate onto principal axes → fix reflection signs deterministically → scale to RMS radius 40 (Phase 1's world-unit scale, so the frontend swap is a data change, not a camera retune).

### 8. Snapshot (`snapshot.py`)

Determinism contract: **same cached prices + same config = byte-identical artifact.** Enforced by sorted tickers, sorted JSON keys, floats rounded to 6 decimals, and `created_at` kept *outside* the hashed content. Filename: `snapshot-{window_end}-{hash12}.json`. `cli.py verify` re-hashes any artifact and checks its embedded `content_hash`.

```json
{
  "schema_version": "2a.1",
  "config":  { "window_end": "...", "window_days": 90, "source": "stooq", ... },
  "inputs":  { "universe_hash": "...", "returns_panel_hash": "...", "excluded_tickers": [...] },
  "summary": { "n_stars": 0, "mean_pairwise_correlation": 0.0,
               "shrinkage_alpha": 0.0, "embedding_stress_1": 0.0 },
  "stars":   [ { "ticker": "...", "name": "...", "sector": "...", "cap_tier": "...",
                 "position": { "x": 0, "y": 0, "z": 0 } } ],
  "content_hash": "..."
}
```

---

## Testing

~117 tests, **no live network in any test**: parsers run against saved real-shape payloads, ingestion against crafted gappy fixtures, and the math against synthetic panels with **planted ground truth** — block-correlation returns whose true structure is known, and planted 3D geometries whose distances must embed back to the original configuration (Procrustes disparity < 0.01). The shrinkage-direction and planted-geometry tests are the "no placeholder mathematics" enforcement: they fail if the math is decorative.

---

## Out of Scope (Phase 2A)

Rolling windows and Procrustes alignment across time (2C), MST extraction and centrality (2B), frontend rendering changes (2B), live serving — there is deliberately no FastAPI here yet.
