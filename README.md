# Market Constellations

A real time 3D visualization that renders the US equity market as a navigable galaxy. Star position is not designed by hand. It is derived from how each stock actually co-moves with every other stock, computed with a real quantitative pipeline (Ledoit-Wolf shrinkage, Mantegna distance, MDS embedding, minimum spanning tree) and then rendered and animated in the browser.

The centerpiece is a temporal replay engine: scrub weekly through 2019 to present and watch the market's correlation structure contract during the COVID crash and recover afterward, with a Designed vs Measured toggle that morphs between an artistic layout and the data-derived one.

[![CI](https://github.com/akinaroloye/market-constellations/actions/workflows/ci.yml/badge.svg)](https://github.com/akinaroloye/market-constellations/actions/workflows/ci.yml)

---

## What this is

| Layer | What it does |
|---|---|
| Data pipeline (Python) | Ingests real daily prices, computes Ledoit-Wolf shrunk correlations, converts them to a proper distance metric, embeds the market into 3D, extracts a minimum spanning tree, and writes a deterministic, content-hashed JSON artifact. |
| Temporal engine (Python) | Rolls that pipeline weekly across 2019 to present, aligns the resulting sequence with orthogonal Procrustes analysis so the animation shows genuine structural change instead of arbitrary rotation, and writes a compact time series artifact. |
| Frontend (TypeScript, React, Three.js) | Loads the artifacts and renders them. It never recomputes any statistics. It interpolates, morphs, and animates what the backend already proved. |

The project deliberately separates "what is true" (computed once, in Python, tested, hashed) from "what is shown" (rendered continuously, in the browser, at 60 frames per second).

---

## Why it exists

Most portfolio visualizations place data points by hand and call the result a network. This project starts from the opposite constraint: every star's position must be a consequence of real market data, and every claim the UI makes (a stock is a structural hub, two stocks are connected, the market is contracting) must be traceable to a specific number in a specific artifact. Where the honest answer is "the data does not support a clean shape," the project says so rather than prettying it up. The 3D embedding of the real market carries a Kruskal stress of about 0.27, and that number is published in the artifact rather than hidden.

---

## Quick start

```bash
# Frontend (uses the committed canonical artifacts, no Python required)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

```bash
# Backend (optional, only needed to regenerate the artifacts)
cd backend
python -m venv .venv
.venv/Scripts/pip install -e ".[dev]"     # Windows
# .venv/bin/pip install -e ".[dev]"       # macOS or Linux

setx TIINGO_API_KEY "your-token"          # free key from tiingo.com
.venv/Scripts/python -m market_pipeline.cli build-series --range-start 2019-01-01 --range-end 2026-06-12
```

See [backend/README.md](backend/README.md) for the full pipeline walkthrough and [docs/architecture.md](docs/architecture.md) for diagrams and design rationale.

---

## Interacting with it

| Input | Effect |
|---|---|
| Timeline play, scrub, speed | Replays market structure weekly from 2019 to present. Playback speed adapts to the data: it slows through turbulent periods such as the COVID crash and glides through calm ones. |
| Bookmark markers | Jump instantly to a labeled historical moment (seeded with the COVID crash; the framework accepts more without any code change). |
| Designed / Measured toggle | Morphs between a hand designed spiral layout and the correlation derived layout, so the difference between art and measurement is visible, not just claimed. |
| Click a star | Enters focus mode. The camera frames the star and its entire correlation neighborhood, not just the star. Connected companies are named in the side panel and pulse gently in the scene. |
| Click the focused star again, press Escape, or click empty space | Returns to the overview. The camera eases back rather than snapping. |
| Drag / scroll | Orbit and zoom. Dragging never changes selection, so an accidental click during a camera move cannot happen. |

The interface is always in exactly one of two states, OVERVIEW or FOCUSED, and every transition between them is animated and reversible.

---

## Architecture

```mermaid
flowchart LR
    subgraph Backend["Backend, Python"]
        A[Tiingo API] --> B[Parquet cache]
        B --> C[Log returns]
        C --> D["Ledoit-Wolf shrinkage\ncorrelation"]
        D --> E["Mantegna distance\nd = sqrt(2(1-rho))"]
        E --> F["SMACOF 3D embedding\nwarm started per window"]
        E --> G["Minimum spanning tree\n+ hub / bridge roles"]
        F --> H["Orthogonal Procrustes\nalignment across time"]
        H --> I["Content-hashed\nJSON artifacts"]
        G --> I
    end

    subgraph Frontend["Frontend, TypeScript + React + Three.js"]
        I --> J[Artifact loader and validator]
        J --> K["Replay driver\none shared position buffer"]
        K --> L[Stars, edges, camera, panels]
    end
```

Full diagrams (component hierarchy, data flow, temporal pipeline) are in [docs/architecture.md](docs/architecture.md).

---

## Engineering highlights

**Orthogonal Procrustes alignment across time.** Independent 3D embeddings of consecutive time windows are arbitrary up to rotation and reflection. Animating them directly produces a galaxy that spins and flips for no reason. Each weekly frame is aligned to the previous one by solving for the optimal rotation and reflection (via SVD), deliberately excluding scale, so genuine contraction of the market during a crisis stays visible instead of being normalized away. Combined with warm starting each week's embedding from the previous week's solution, this took the mean frame to frame alignment residual from 0.54 (visibly chaotic) to 0.07 (smooth, with motion concentrated exactly where the market actually moved).

**Statistically defensible correlation, not a naive Pearson matrix.** With around 120 assets and a 90 day window, the sample correlation matrix is in the N greater than or equal to T regime, meaning it is not even guaranteed to be full rank. Ledoit-Wolf shrinkage is used instead, and the estimated shrinkage intensity is published in every artifact.

**A determinism contract, enforced by tests.** The same cached prices and the same configuration always produce a byte-identical artifact: sorted keys, rounded floats, and a content hash that a verify command re-checks. This is what makes the visualization reproducible rather than "trust me."

**A hard boundary between computed truth and rendered presentation.** All statistics live in the backend. The frontend is a strict consumer of artifacts. When the project needed a minimum spanning tree for the constellation lines, it was computed in the backend from the true distance matrix, not approximated from the lossy 3D coordinates already on screen, specifically to avoid rendering something that looked plausible but was not actually correct.

**Zero per frame React re-renders during replay.** The playhead lives in a mutable ref advanced inside a single Three.js render loop. Positions are written into one reused typed array that stars, edges, and the camera all read. Live text readouts are isolated in a separately throttled component outside the WebGL canvas subtree.

---

## Tech stack

| Area | Technology |
|---|---|
| Data and quant pipeline | Python 3.12, NumPy, pandas, SciPy, scikit-learn, PyArrow, httpx |
| Frontend | TypeScript, React 18, Vite |
| 3D rendering | Three.js via react-three-fiber, drei, and react-three-postprocessing |
| Backend testing | pytest, ruff |
| Frontend testing | Vitest, React Testing Library |
| Data source | Tiingo API (adjusted daily equity prices), cached to Parquet |
| CI | GitHub Actions: backend lint and test, frontend typecheck, test, and build |

---

## Testing and CI

166 backend tests and 138 frontend tests, all deterministic and running against synthetic or cached fixtures. No test hits a live network.

Backend tests include planted ground truth checks: synthetic data with a known correlation structure must be recovered, and a known 3D point configuration run through the embedding must come back out (up to rotation, which is expected and tested for). The alignment module is tested against the specific claim it makes, that aligning a sequence reduces frame to frame displacement by an order of magnitude compared to leaving it unaligned.

Frontend tests cover every pure function beneath the Three.js layer (interpolation, interaction classification, artifact validation, neighbor lookup) but deliberately do not attempt to unit test WebGL components, since jsdom cannot run WebGL. That boundary is a stated design decision, not an oversight.

Every push and pull request runs backend lint and tests plus frontend typecheck, tests, and a production build via GitHub Actions. See `.github/workflows/ci.yml`.

---

## Project structure

```
market-constellations/
├── backend/                    Python data and quant pipeline
│   ├── src/market_pipeline/    ingestion, returns, correlation, distance,
│   │                           embedding, MST, alignment, temporal, snapshot,
│   │                           series, CLI
│   ├── tests/                  166 tests
│   ├── data/universe.csv       curated 124 stock universe, 10 sectors
│   └── artifacts/              committed, content-hashed output artifacts
├── frontend/                   React + Three.js application
│   ├── src/components/Galaxy/  Three.js scene: stars, edges, camera, replay
│   ├── src/components/UI/      DOM overlays: timeline, panels, toggles
│   ├── src/utils/               pure, unit-tested logic beneath the rendering
│   └── src/types/               shared type definitions
├── docs/                       architecture, MST analysis, demo script
└── .github/workflows/ci.yml    continuous integration
```

---

## Status

| Phase | Status | Scope |
|---|---|---|
| 1, Static galaxy | Complete | Deterministic artistic layout, camera, selection |
| 2A, Correlation pipeline | Complete | Real prices to Ledoit-Wolf correlation to Mantegna distance to 3D embedding |
| 2B, Constellations | Complete | Minimum spanning tree, structural roles, Designed vs Measured morph |
| 2C, Temporal engine | Complete | Weekly replay 2019 to present, Procrustes alignment, adaptive playback |
| UX refinement | Complete | Overview and Focused interaction model, neighborhood aware camera |
| 2D, Crisis replays | Planned | Curated 2008 replay with survivorship bias handling |

## License

MIT
