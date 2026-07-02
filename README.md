# Market Constellations

> An immersive 3D galaxy of financial markets — 50 real stocks rendered as glowing stars, arranged by sector across logarithmic spiral arms.

![Market Constellations — default galaxy view](docs/screenshots/galaxy-default.png)

---

## Overview

Market Constellations transforms static market structure into a navigable star galaxy. Each star is a real publicly traded company:

| Visual property | Market meaning |
|---|---|
| Position | Sector, placed along a logarithmic spiral arm |
| Size | Market-capitalisation tier (Large / Mid / Small Cap) |
| Colour | Sector (Technology, Finance, Healthcare, Energy, Consumer) |
| Pulse | Subtle independent oscillation — deterministic per ticker |
| Bloom | Emissive glow amplified by post-processing |

Click any star to focus the camera on it and read its details. Press `Escape` or click empty space to return to the full-galaxy view.

---

## Quick Start

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

---

## Interactions

| Input | Effect |
|---|---|
| Timeline PLAY / scrub / speed | Replay market structure weekly from 2019→present; adaptive playback slows through turbulent periods (e.g. the crash) and glides through calm ones |
| COVID bookmark | Jump the replay instantly to the March-2020 crash |
| DESIGNED / MEASURED toggle | Morph between the artistic layout and the correlation-derived one |
| Click star | Focus — camera frames the star **and its whole neighbourhood**; connected companies are named in the panel and gently pulse in the galaxy |
| Click focused star again / `Escape` / empty space | Return to overview (camera eases back) |
| Hover star | Pointer cue + subtle lift |
| Drag | Orbit (never changes selection) · Scroll | Zoom |

The app is always in one of two states — **OVERVIEW** or **FOCUSED**. Entering focus frames the local network and shrinks unrelated stars so the neighbourhood dominates; leaving it eases the camera back to the overview. Auto-rotation runs only in an idle overview — the replay itself is the motion.

---

## Tech Stack

| Layer | Library | Version |
|---|---|---|
| 3D renderer | Three.js | 0.168 |
| React–Three.js bridge | @react-three/fiber | 8 |
| 3D helpers & controls | @react-three/drei | 9 |
| Post-processing | @react-three/postprocessing + postprocessing | 2 + 6 |
| UI framework | React | 18 |
| Language | TypeScript | 5 |
| Build | Vite | 5 |
| Tests | Vitest + React Testing Library | 2 + 16 |

---

## Project Structure

```
cratz/
├── frontend/                 # React + Three.js application
│   ├── src/
│   │   ├── components/
│   │   │   ├── Galaxy/       # Three.js scene components
│   │   │   │   ├── GalaxyScene.tsx     # Root: Canvas, state, camera
│   │   │   │   ├── StarField.tsx       # Renders 50 star meshes
│   │   │   │   ├── Star.tsx            # Per-star mesh + interaction
│   │   │   │   ├── GalacticCore.tsx    # Visual origin marker
│   │   │   │   ├── BackgroundStars.tsx # Ambient star field
│   │   │   │   └── CameraRig.tsx       # Camera lerp on selection
│   │   │   └── UI/
│   │   │       └── StockInfo.tsx       # Selected-stock overlay
│   │   ├── data/
│   │   │   └── stocks.ts     # 50 real tickers with sector + cap tier
│   │   ├── types/
│   │   │   └── market.ts     # Core types + sector colours + cap radii
│   │   └── utils/
│   │       ├── positioning.ts  # Galaxy generation algorithm
│   │       └── prng.ts         # Mulberry32 seeded PRNG
│   └── package.json
├── backend/                  # Phase 2+ — Python / FastAPI
└── docs/
    ├── architecture.md
    ├── demo-script.md
    └── screenshots/
```

---

## Development

```bash
cd frontend

npm run dev          # start dev server at localhost:5173
npm test             # run all tests (45 tests, 4 suites)
npm run typecheck    # tsc --noEmit, strict mode
npm run build        # production build
npm run test:watch   # vitest in watch mode
```

### Testing philosophy

Three.js components are not unit-tested — WebGL is not available in jsdom. Rendering logic is intentionally separated from business logic so the parts that matter are covered:

| Suite | Tests | What it covers |
|---|---|---|
| `stocks.test.ts` | 5 | Data integrity — 50 tickers, no duplicates, correct sectors |
| `prng.test.ts` | 7 | Mulberry32 — determinism, range, distribution |
| `positioning.test.ts` | 27 | Spiral placement, scatter bounds, phase independence |
| `StockInfo.test.tsx` | 6 | Overlay content, opacity states, tier labels |

---

## Architecture

See [docs/architecture.md](docs/architecture.md) for the full component hierarchy, data flow diagram, and galaxy generation pipeline.

---

## Screenshots

> Add screenshots to `docs/screenshots/` after running `npm run dev`.
> Suggested captures: full galaxy view · selected stock (AAPL) · zoomed-in cluster

![Selected stock view](docs/screenshots/galaxy-selected.png)

---

## Design Decisions

**Logarithmic spiral arms** — the canonical galaxy shape. Paired sectors (Technology / Finance, Healthcare / Energy) are placed on opposite arms at the same radial distance, making the visual symmetry mean something: these sectors are roughly equal in scale and counter-cyclical in behaviour.

**Mulberry32 PRNG** — seeded with per-stock constants so galaxy layout is fully deterministic across page loads. Different seed streams for position scatter and animation phase ensure the two are statistically independent.

**Separation of business and rendering logic** — `positioning.ts` knows nothing about Three.js. Galaxy geometry is a pure TypeScript computation, fully testable without a browser.

**Imperative `useFrame` mutations** — emissive intensity and scale are mutated directly on Three.js objects each frame rather than through React state, bypassing the reconciler entirely. This keeps the render loop at 60fps regardless of selection state changes.

**Bloom as amplifier, not substitute** — stars are fully legible with bloom disabled. The post-processing step amplifies emissive materials; it does not create the visual effect.

---

## Phase Roadmap

| Phase | Status | Scope |
|---|---|---|
| 1 — Static Galaxy | **Complete** | 50 stocks, spiral arms, selection, camera |
| 2A — Correlation Pipeline | **Complete** | Python backend: real prices → Ledoit-Wolf correlation → Mantegna distance → SMACOF 3D embedding → versioned snapshot artifacts ([backend/README.md](backend/README.md)) |
| 2B — Constellations | **Complete** | Designed↔Measured morph toggle over the same 124-stock universe; MST constellation edges (computed in the backend from true distances); artifact-driven metadata panel |
| 2C — Time | **Complete** | Rolling weekly windows 2019→present (389 frames), orthogonal-Procrustes-aligned + warm-started for smooth motion, replay scrubber with play/speed/bookmarks, live metrics, edge fade in/out |
| 2D — Crisis Replays | Planned | Curated 2008 replay (survivorship-bias handling) atop the 2C engine |
| 3 — Advanced Interactions | Future | Portfolio constellations, filters, sector overlays |
