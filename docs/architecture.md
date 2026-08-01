# Architecture

Market Constellations has two halves that meet at a file boundary, not an API boundary.

The **backend** (Python) computes real market structure once and writes it to versioned, content-hashed JSON artifacts. The **frontend** (TypeScript, React, Three.js) loads those artifacts and renders them. The frontend never computes a correlation, a distance, an embedding, or a spanning tree. If a number appears on screen, it was computed in Python, tested, and hashed first.

---

## System overview

```mermaid
flowchart TB
    subgraph DATA["Data source"]
        TIINGO[Tiingo API\nadjusted daily equity prices]
    end

    subgraph BACKEND["Backend pipeline, Python"]
        CACHE[Parquet cache]
        RETURNS[Log returns]
        CORR[Ledoit-Wolf shrunk correlation]
        DIST[Mantegna distance]
        EMBED[SMACOF 3D embedding]
        MST[Minimum spanning tree\n+ hub / bridge roles]
        ALIGN[Orthogonal Procrustes alignment\nacross weekly windows]
        ARTIFACT[Content-hashed JSON artifacts\nsnapshot + series]
    end

    subgraph FRONTEND["Frontend, React + Three.js"]
        LOAD[Artifact loader\n+ schema validation]
        DRIVER[Replay driver\nshared position buffer]
        SCENE[Stars, edges, camera,\ntimeline, panels]
    end

    TIINGO --> CACHE --> RETURNS --> CORR --> DIST --> EMBED
    DIST --> MST
    EMBED --> ALIGN --> ARTIFACT
    MST --> ARTIFACT
    ARTIFACT --> LOAD --> DRIVER --> SCENE
```

---

## Part 1: the correlation pipeline (single window)

```mermaid
flowchart LR
    A[Aligned price panel\ndates x tickers] --> B["Log returns\nr_t = ln(P_t / P_t-1)"]
    B --> C["Ledoit-Wolf shrinkage\nSigma_hat = (1-a)S + aF\nalpha published"]
    C --> D["Mantegna distance\nd = sqrt(2(1-rho))"]
    D --> E[SMACOF 3D embedding\nfull distance matrix]
    D --> F[Minimum spanning tree\nN-1 edges]
    E --> G[Canonical orientation\nPCA axes, fixed signs, RMS scale]
    F --> H[Node classification\nhub / bridge / peripheral / normal]
    G --> I[snapshot artifact\ncontent hash]
    H --> I
```

Ingestion aligns on the intersection of trading days across the universe. Prices are never forward filled, because filling manufactures zero returns and silently deflates correlation estimates. A ticker missing more than 5 percent of observations in the window is excluded and named in the diagnostic report rather than patched.

The correlation estimator matters more than it looks. With roughly 120 assets and a 90 day window, the sample correlation matrix sits in the N is greater than or equal to T regime: it is not even guaranteed to be full rank, and its off-diagonal entries are mostly estimation noise. Ledoit-Wolf shrinkage pulls the matrix toward a structured target with an analytically optimal shrinkage intensity, and that intensity, alpha, is published in every artifact as evidence the estimation problem was taken seriously rather than ignored.

Mantegna distance, `d = sqrt(2(1 - rho))`, is the published transform (Mantegna, 1999) that turns correlation into a proper metric. That is what licenses treating the market as a geometric space at all: perfectly correlated stocks sit at distance zero, uncorrelated stocks at `sqrt(2)`, perfectly anti-correlated stocks at distance two.

The embedding and the minimum spanning tree are computed from the same distance matrix but independently of each other. The minimum spanning tree is deliberately built from the true distance matrix, not approximated from the embedded 3D coordinates, because the 3D embedding is lossy (see below) and an MST built from lossy coordinates would draw connections that do not reflect the real correlation structure.

One honest number: the 3D embedding of the real ~120 stock universe carries a Kruskal stress-1 of about 0.27. Real market correlation structure is high dimensional, and forcing it into three dimensions necessarily distorts distances. The embedding preserves cluster topology, meaning which stocks belong together, rather than exact pairwise distances, and the artifact publishes its own stress value so this is disclosed rather than hidden.

---

## Part 2: the temporal engine (rolling series)

```mermaid
flowchart TB
    A["For each weekly window end\n2019-01 to present, about 389 frames"] --> B["Slice trailing 90 day window"]
    B --> C[Run the Part 1 pipeline]
    C --> D["Warm start SMACOF from\nthe previous week's solution"]
    D --> E[Raw embedding for this week]
    E --> F{First frame?}
    F -->|yes| G["Canonical orientation\nabsolute scale, no rescale"]
    F -->|no| H["Orthogonal Procrustes align\nto the previous ALIGNED frame\nrotation + reflection only, no scale"]
    G --> I[Aligned sequence]
    H --> I
    I --> J["Apply ONE global scale\nto every frame"]
    J --> K[series artifact\nuniverse stored once + frames array]
```

This is the part of the project with the most engineering weight. Two decisions turn a sequence of independent, unrelated embeddings into an animation that means something.

**Orthogonal Procrustes alignment.** An MDS embedding is only defined up to rotation and reflection: nothing in the mathematics fixes which way "up" is. If you embed 389 consecutive weekly windows independently and animate them in sequence, the galaxy spins and flips essentially at random, and the motion carries no information. Each week's embedding is aligned to the previous, already aligned week by solving the orthogonal Procrustes problem: find the rotation and reflection matrix `R` (via SVD of the cross covariance) that best maps this week's points onto last week's points. Scale is deliberately excluded from that optimization. A real market contraction, correlations moving toward one during a crisis, genuinely shrinks the embedded point cloud, and if the alignment step were allowed to rescale it away, the single most informative visual signal in the entire project would disappear.

**Warm started embedding.** Even after alignment, independently solved embeddings for similar consecutive weeks can land in different local minima of the SMACOF optimization, which reintroduces jitter that alignment alone cannot fully remove. Seeding each week's embedding with the previous week's solution, rather than a fresh random start, keeps consecutive solutions in the same neighborhood of the solution space to begin with. Measured on the production series, this took the mean frame to frame alignment residual from 0.54, visibly chaotic, to 0.07, smooth, with motion concentrated almost entirely in weeks where the market actually moved.

Universe membership is held constant across the whole series: only tickers with continuous history over the full range are included, and any exclusion (for example a 2019 spin-off with a late start date) is named in the diagnostic report. A framework of dated bookmarks (seeded with the COVID crash) lets future crisis periods be added as pure data with no change to the replay architecture.

The determinism contract holds for the series exactly as it does for a single snapshot: the same cached prices and the same configuration produce a byte-identical artifact, verified by a content hash.

---

## Part 3: frontend rendering

### Component hierarchy

```mermaid
flowchart TB
    APP[App] --> SCENE[GalaxyScene\nstate root: mode, selection, playhead]
    SCENE --> CANVAS["Canvas, react-three-fiber"]
    SCENE --> OVERLAYS[DOM overlays]

    CANVAS --> BG[BackgroundStars]
    CANVAS --> CORE[GalacticCore]
    CANVAS --> FIELD[StarField]
    FIELD --> STAR["Star, one per ticker\nposition, pulse, focus scale, hover"]
    CANVAS --> EDGES[ConstellationEdges\none additive LineSegments]
    CANVAS --> MORPH[MorphDriver\nnull, eases Designed <-> Measured]
    CANVAS --> REPLAY[ReplayDriver\nnull, advances playhead, writes shared buffer]
    CANVAS --> CAM[CameraRig\nnull, frames neighborhood, returns to overview]
    CANVAS --> BLOOM[EffectComposer + Bloom]

    OVERLAYS --> TIMELINE[ReplayTimeline\nscrub, play, speed, bookmarks]
    OVERLAYS --> READOUT[ReplayReadout\nthrottled ~8Hz, outside the canvas]
    READOUT --> METRICS[LiveMetricsPanel]
    READOUT --> INFO["StockInfo\nselected stock + connected neighbors"]
    OVERLAYS --> TOGGLE[ModeToggle]
```

### Replay data flow

```mermaid
flowchart LR
    SERIES[series artifact] --> LOADER[loadSeries\nvalidate schema]
    LOADER --> GALAXY[buildSeriesGalaxy\nRenderStar list + designed layout]
    GALAXY --> DRIVER["ReplayDriver, inside useFrame"]
    PLAYHEAD["playhead ref\n0 to frame count minus 1"] --> DRIVER
    DRIVER --> BUFFER["shared Float32Array\none entry per star"]
    BUFFER --> STARS[Star components read by index]
    BUFFER --> EDGES2[ConstellationEdges reads by index]
    BUFFER --> CAM2[CameraRig reads selected index]
    NEIGHBORS["neighbour flag buffer\nUint8Array"] --> STARS
    NEIGHBORS --> CAM2
```

The playhead is a mutable ref, not React state, advanced once per frame inside a single `useFrame` callback. That callback interpolates between the two bracketing weekly frames, composes the Designed to Measured morph, and writes the result into one reused typed array. Every star, the edge renderer, and the camera all read from that same buffer by index. No per-frame React re-render happens anywhere in the replay path.

Constellation edges render as a single additive `LineSegments` object. When the playhead crosses a frame boundary, the renderer computes the union of the two bracketing frames' minimum spanning tree edges and fades each edge's opacity by its presence in each frame, so a relationship that is forming or dissolving fades smoothly rather than popping in or out.

Live text, the metrics panel and the selected stock's structural role, is updated by a separate component throttled to about 8 times per second and deliberately kept outside the Canvas subtree, so text updates never trigger a WebGL re-render.

### The Designed and Measured layouts

Both modes render the same underlying set of stocks. The Designed layout is a hand authored logarithmic spiral (two arms, ten sectors, paired sectors on opposite arms) generated deterministically from a seeded PRNG, purely for visual contrast. The Measured layout is the correlation derived position taken verbatim from the artifact. A single shared scalar in the range zero to one drives the morph between them with frame rate independent exponential easing, and every star and every edge independently interpolates by that same scalar, so the transition reads as one coordinated transformation rather than fifty separate motions.

### The interaction model

The application is always in exactly one of two states, OVERVIEW or FOCUSED. A pointer gesture is classified as a click only if it moved less than six pixels between press and release; anything more is treated as a camera drag and never changes selection, which removes an entire category of accidental selection or deselection during orbiting. Clicking the already focused star again, pressing Escape, or clicking empty space all return to OVERVIEW, and the camera eases back to the overview position rather than snapping, so leaving focus mode reads as a deliberate transition.

On entering focus, the camera computes its target distance from the spatial extent of the selected star's correlation neighbors, not from a fixed distance, so the frame always shows the star and its entire local network rather than just the star in isolation. Non-neighbor stars shrink slightly (about 18 percent, by size rather than brightness) so the relevant neighborhood visually dominates the scene, and the named neighbors in the side panel pulse gently in place, giving a direct visual link between the text list and the stars it refers to.

Automatic camera rotation runs only while the scene is idle, meaning nothing is playing and nothing is focused, so the scene never has two independent motions competing for attention at once.

---

## Testing boundary

Three.js and WebGL components are not unit tested, because jsdom cannot execute WebGL and a mocked renderer would not be testing anything real. That is a stated boundary, not an oversight. Everything beneath that boundary is tested: interpolation math, interaction classification, artifact schema validation, neighbor lookup, and every backend statistical stage, including planted ground truth tests where a synthetic dataset with a known correlation structure or a known 3D point configuration must be recovered by the pipeline.

See [mst-analysis.md](mst-analysis.md) for concrete structural findings surfaced by the minimum spanning tree on the production universe, and [demo-script.md](demo-script.md) for a suggested walkthrough.
