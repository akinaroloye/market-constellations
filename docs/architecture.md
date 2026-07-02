# Architecture — Market Constellations

Two halves: a **Python data pipeline** (Phase 2A) that turns real market prices into deterministic galaxy snapshots, and a **React/Three.js frontend** (Phase 1) that renders them. They meet at a single JSON artifact — the backend never serves requests; the frontend never computes statistics.

---

# Part I — Data Pipeline (backend, Phase 2A)

```
  Tiingo API  ──▶  Parquet cache  ──▶  aligned price panel (dates × tickers)
                                           │  intersection of trading days,
                                           │  >5% missing ⇒ excluded & reported
                                           ▼
                                      log returns  r_t = ln(P_t / P_{t-1})
                                           │
                                           ▼
                              Ledoit-Wolf shrunk correlation
                              Σ̂ = (1−α)·S + α·F   (α published)
                                           │
                                           ▼
                              Mantegna distance  d = √(2(1−ρ))
                                           │
                                           ▼
                          SMACOF 3D embedding (full distance matrix)      ──┐
                          + canonical orientation (PCA axes, fixed signs,    │ both consume
                            RMS radius 40)   stress-1 published              │ the distance
                                           │                                 │ matrix; MST is
                          minimum spanning tree (Mantegna distance) ────────┘ RNG-free, so it
                          N-1 edges, hub + bridge diagnostics                 cannot perturb
                                           │                                 the embedding
                                           ▼
                        snapshot-{date}-{hash}.json   (content-hashed,
                        byte-identical for identical inputs + config;
                        carries stars[] + edges[])
```

The MST (Phase 2B) is extracted in the backend from the **true** Mantegna distance matrix, not from the lossy 3D embedding — so the constellation edges reflect real correlation structure. The frontend renders the edge list verbatim and never recomputes structure. Adding the MST stage was purely additive: star positions in the 2b artifact are byte-identical to the 2a artifact.

Each star also carries a backend-computed structural **role** (`hub` / `bridge` / `peripheral` / `normal`) and MST `degree` (schema `2b.2`) — one definition of "what is a hub," computed once and rendered by the frontend, never re-derived. See [mst-analysis.md](mst-analysis.md) for what these surface (e.g. Home Depot as the structural hub, AMD–EA as the weakest bridge).

Every stage returns a diagnostic report (ingestion exclusions by name, returns statistics, shrinkage α, embedding stress); the CLI prints them all. Statistical decisions and their defenses are documented in [backend/README.md](../backend/README.md). One honest number worth knowing: real market structure is intrinsically high-dimensional, so the 3D embedding of ~100+ real assets carries Kruskal stress-1 around 0.26 — substantial distance distortion. The embedding preserves cluster topology (which stocks belong together) rather than exact pairwise distances, and the artifact publishes its own stress so nobody has to take the layout on faith.

---

# Part I·b — Temporal engine (Phase 2C)

The single snapshot generalises to a **rolling series**: a 90-day window stepped **weekly** across 2019→present (~389 frames). Each frame reuses the entire per-window pipeline above; the new work is making the sequence *animatable*.

```
for each weekly window-end:
    slice trailing 90 trading days  →  returns → LW corr → Mantegna distance
    embed_raw (SMACOF, warm-started from previous frame)   ← temporal continuity
    MST + node roles
        │
        ▼
 anchor frame 0 (canonical orientation, absolute scale)
 chain orthogonal Procrustes: align each frame to the previous ALIGNED frame
 apply ONE global scale to all frames   ← contraction stays visible
        │
        ▼
 series artifact (schema 2c.1): universe (once) + frames[] + bookmarks
```

Two decisions make the motion meaningful rather than chaotic:

- **Orthogonal Procrustes alignment** (rotation + reflection via SVD, **no scale**) chained frame-to-frame. Independent MDS embeddings are arbitrary up to rotation/reflection; without alignment the galaxy spins randomly and motion means nothing. Scale is deliberately *not* solved for, so genuine contraction (correlations→1 in a crisis) remains visible.
- **Warm-started embedding**: each window's SMACOF is initialised from the previous window's solution. Similar consecutive windows otherwise settle in different local minima and jitter. Warm-starting dropped the mean frame-to-frame alignment residual from **0.54 (chaotic) to 0.07 (smooth)** — calm weeks barely move; only real structural shifts (the COVID crash) produce large motion.

Membership is held constant (tickers with continuous history over the range; others excluded and reported — e.g. DOW spun off 2019, LIN history starts mid-range). Bookmarks (seeded with COVID-2020) are pure data — adding 2008/SVB needs no code change. Same cache + config ⇒ byte-identical series.

---

# Part II — Frontend (Phase 1 + 2B + 2C replay)

## Replay rendering (Phase 2C)

The frontend loads the series and renders it with **zero per-frame React re-renders**:

- A continuous `playheadRef` (a ref, not state) is advanced inside one `useFrame` **ReplayDriver**, which interpolates the measured layout between the two bracketing frames and composes the Designed↔Measured morph into a single reused `Float32Array`. Stars, edges and camera all read that shared buffer.
- **Edges** render as one additive `LineSegments`; on a frame crossing it rebuilds the union of the two bracketing frames' MST edges, and each frame fades every edge's alpha by its presence in each frame (`edgeAlpha`) — so relationships fade in and out smoothly, no popping.
- The **timeline** (draggable scrub, play/pause, speed, bookmarks) updates its thumb imperatively via `requestAnimationFrame` reading the playhead; **live metrics + the selected star's structural role** update in a separate throttled (~8 Hz) DOM component kept *outside* the Canvas subtree. Nothing high-frequency touches React reconciliation.

All the interpolation math (`frameBracket`, `advancePlayhead`, `unionEdges`, `edgeAlpha`, `interpolateSummary`, `bookmarkFrameIndex`) lives in pure, unit-tested functions; the R3F components are thin wrappers over them.

## Exploration model (UX pass)

The app is always in one explicit state — **OVERVIEW** or **FOCUSED(ticker)** — with deliberate, reversible, animated transitions:

- **Drag vs click** (`classifyPointerIntent`): orbiting never changes selection; only a genuine click selects. Clicking a focused star again, `Escape`, or empty space all return to OVERVIEW.
- **Camera frames the neighbourhood, not the node**: on focus, `CameraRig` derives its distance from the *spatial extent of the selected star's 1-hop neighbours* (`framingDistance`), settles, then releases zoom to the user; deselecting eases target→origin and distance→overview while preserving the orbital angle, and yields the instant the user grabs the camera.
- **Focus mode**: non-neighbour stars shrink ~18% (size, not brightness) so the local network dominates; the named neighbours gently pulse, linking the panel's **connected-stocks list** to their stars.
- **Adaptive playback** (`adaptiveSpeed`): playback velocity is modulated by each frame's stored displacement — turbulent frames slow, calm frames glide — spending screen time where change happens, using only existing data.
- **Auto-rotate** runs only in an idle, unfocused overview; during replay or focus the scene has a single intentional motion.

Neighbour state is shared via one `Uint8Array` flag buffer written by the throttled (~8 Hz) DOM readout and read by the stars (pulse/shrink) and camera (framing) — no per-frame React work.

## Designed ↔ Measured (Phase 2B)

The frontend loads the canonical artifact (synced into a gitignored `snapshot.generated.json` by `scripts/sync-artifact.mjs`; the backend file stays the single source of truth) and renders the **same 124-star universe** in two layouts:

- **Designed** — the Phase 1 artistic spiral, extended to all 10 sectors, generated deterministically per star.
- **Measured** — the correlation-derived positions, taken verbatim from the artifact.

A single shared scalar `morphRef ∈ [0,1]` drives the transition. `MorphDriver` eases it toward the target (0 or 1) with frame-rate-independent exponential damping; every `Star` and every constellation edge independently computes `lerp(designed, measured, morph)` each frame. The only shared mutable state is that one number — stars and edges stay decoupled. Selection (keyed by ticker) and camera state survive the toggle; `CameraRig` follows the selected star's *live morphed* position.

The **MST constellation** renders as one additive `LineSegments` with per-vertex colours: faint cool grey by default — tuned *below* the bloom `luminanceThreshold` so resting edges recede (galaxy first, graph second) — and on selection the incident edges brighten *above* the threshold (so they glow) while the rest fade nearly to black. The highlight is tinted a restrained 30% toward the selected star's sector colour, so a selected constellation carries the star's identity. The **metadata panel** reads `summary`/`config` straight from the artifact (no hardcoded values); when a star is selected, **StockInfo** surfaces only that star's structural role and MST degree — never global market facts.

## Component Hierarchy

```
App
└── GalaxyScene                         (state root: selectedTicker, galaxy)
    │
    ├── [Canvas]                         (WebGL context, R3F renderer)
    │   │
    │   ├── BackgroundStars              (drei Stars — 5,000 point-sprite field)
    │   ├── GalacticCore                 (white/gold sphere at origin, visual anchor)
    │   │
    │   ├── StarField                    (receives galaxy[], selectedTicker, onSelect)
    │   │   └── Star × 50               (mesh + useFrame: pulse + emissive lerp + onClick)
    │   │
    │   ├── InteractionListener          (null — pointer events → pause auto-rotate)
    │   ├── OrbitControls                (drei — drag / zoom / auto-rotate)
    │   ├── CameraRig                    (null — lerps camera toward selected star)
    │   │
    │   └── EffectComposer
    │       └── Bloom
    │
    └── StockInfo                        (DOM overlay, absolute-positioned)
```

---

## Data Flow

```
  Static data
  ──────────
  STOCKS: StockDefinition[]        (50 tickers, sector, marketCapTier)
      │
      ▼
  buildGalaxy(stocks)
  ├── forEach stock at index i:
  │   ├── getSectorCenter(sector)
  │   │       └── spiralPoint(theta, arm)   r = 10 · e^(0.18θ)
  │   ├── computeStarPosition(i, sector)
  │   │       ├── mulberry32(i · 2654435761)   → position RNG stream
  │   │       └── Box-Muller transform         → Gaussian scatter (σ=7 xz, σ=2.5 y)
  │   └── computePhaseOffset(i)
  │           └── mulberry32(i · 1664525 + 1013904223)  → phase RNG stream (independent)
  │
  ▼
  StockStar[]   (position, color, radius, phaseOffset — all deterministic)
      │
      ├──▶  StarField → Star × 50      (Three.js meshes, emissive spheres)
      │
      ├──▶  selectedStar
      │         ├──▶  CameraRig        (lerp camera toward .position)
      │         └──▶  StockInfo        (DOM overlay — ticker, name, sector, cap tier)
      │
      └──(selection state in GalaxyScene)
               ├── set by Star onClick
               └── cleared by Escape key / Canvas onPointerMissed
```

---

## Galaxy Generation Pipeline

### 1. Spiral arm geometry

Two logarithmic spiral arms, 180° apart:

```
r = SPIRAL_A · e^(SPIRAL_B · θ)    where SPIRAL_A = 10, SPIRAL_B = 0.18

Arm 0 base angle: 0
Arm 1 base angle: π  (mirror of arm 0)
```

Sector arm assignments:

| Sector | Arm | θ | Galactic radius |
|---|---|---|---|
| Technology | 0 | 0.7π | ~14.5 |
| Finance | 1 | 0.7π | ~14.5 (opposite Technology) |
| Healthcare | 0 | 1.8π | ~27.3 |
| Energy | 1 | 1.8π | ~27.3 (opposite Healthcare) |
| Consumer | 0 | 2.8π | ~54.3 |

Paired sectors (Technology/Finance, Healthcare/Energy) are placed on opposite arms at the same radial distance — the visual symmetry reflects their counter-cyclical market relationship.

### 2. Positional scatter

Each stock within its sector cluster uses a **Box-Muller transform** to generate Gaussian offsets from the sector center:

```typescript
function gaussianPair(rng: RNG): [number, number] {
  const u1 = Math.max(rng(), Number.EPSILON)
  const u2 = rng()
  const mag = Math.sqrt(-2 * Math.log(u1))
  return [mag * Math.cos(2π · u2), mag · Math.sin(2π · u2)]
}

position.x = center.x + dx · SCATTER_XZ   (σ = 7)
position.y =            dy · SCATTER_Y    (σ = 2.5)
position.z = center.z + dz · SCATTER_XZ   (σ = 7)
```

### 3. Deterministic seeding

Each stock gets two independent PRNG seeds derived from its array index:

```typescript
// Position scatter — uses a large prime multiplier
positionSeed(i) = (i · 2654435761) >>> 0   // Knuth multiplicative hash

// Animation phase — uses different LCG constants
phaseSeed(i) = (i · 1664525 + 1013904223) >>> 0
```

Both seeds feed a **Mulberry32** generator. Using separate seed streams ensures position scatter and animation phase are statistically independent — a star's location in the galaxy has no correlation with when it pulses.

### 4. Visual properties

| Property | Source |
|---|---|
| `color` | `SECTOR_COLORS[sector]` — constant per sector |
| `radius` | `MARKET_CAP_RADII[marketCapTier]` — 0.6 / 0.4 / 0.25 |
| `phaseOffset` | `computePhaseOffset(i)` — uniform in [0, 2π) |
| `position` | `computeStarPosition(i, sector)` |

---

## Real-time Animation

Each `Star` runs a `useFrame` callback every render tick. Two effects are applied imperatively (bypassing React reconciliation):

**Scale pulse:**
```typescript
scale = 1 + 0.015 · sin(elapsed · 0.3 + phaseOffset)
// Amplitude: 1.5%  |  Period: ~21s  |  Phase: deterministic per star
```

**Emissive intensity lerp:**
```typescript
target = isSelected ? 1.8 : hasSelection ? 0.55 : 0.9
material.emissiveIntensity = lerp(current, target, 0.06)
```

---

## Camera Behaviour

`CameraRig` (null-rendered R3F component) runs in `useFrame`. When a star is selected:

1. `controls.target` lerps toward the star's world position (factor 0.05)
2. Camera position lerps toward `starPos + normalize(cam - starPos) · 30` — approaching from the current orbital angle, stopping 30 units from the star

When nothing is selected, the camera stays put. Deselecting does not snap back to the default view; the user keeps their orbital position and can freely navigate from there.

---

## Post-processing

`EffectComposer` → `Bloom`:

| Parameter | Value | Rationale |
|---|---|---|
| `luminanceThreshold` | 0.2 | Above ambient/directional contribution; only emissive surfaces bloom |
| `luminanceSmoothing` | 0.9 | Gradual falloff, no harsh cutoff artefacts |
| `intensity` | 0.8 | Conservative; stars are legible with bloom disabled |
| `height` | 300 | Bloom render target height; balances quality vs GPU cost |

---

## Key Boundaries

| Boundary | Decision |
|---|---|
| Three.js components | Not unit-tested — WebGL unavailable in jsdom |
| Business logic (`positioning.ts`, `prng.ts`) | Fully tested — pure TypeScript, no Three.js |
| UI components (`StockInfo`) | Tested with React Testing Library |
| Stock data (`stocks.ts`) | Tested for integrity (count, uniqueness, field completeness) |
