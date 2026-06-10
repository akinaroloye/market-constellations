# Demo Script — Market Constellations

## Format

30–90 second live demo or screen recording. The visual does the work — narration should be sparse and confident.

---

## Recommended Script (60 seconds)

### 0–5s — Opening shot

**Camera angle:** Default view. Galaxy auto-rotating.

Let it run for 3–5 seconds before saying anything. The galaxy speaks for itself.

> *"This is Market Constellations — 50 real stocks, rendered as a galaxy."*

---

### 5–20s — Establish the structure

**Action:** No interaction. Let the auto-rotation continue.

> *"Each star is a publicly traded company. Position maps to sector — the two inner arms are Technology and Finance, facing each other. Healthcare and Energy sit further out, also opposite. Consumer is at the tip of the outer arm."*
>
> *"Size is market cap. Colour is sector. Every property has a market meaning."*

**Why this works:** The visual structure encodes real information. You're not pointing at arbitrary dots — you're pointing at a deliberate data design.

---

### 20–40s — Selection interaction

**Action:** Click a large-cap tech star — AAPL or MSFT work best. They're the brightest stars in the technology cluster.

> *"Click any star to focus."*

Let the camera animation complete. Point out:

- Camera glides in from current position, doesn't cut
- Non-selected stars dim slightly but remain visible
- Ticker, name, sector and cap tier appear bottom-left

> *"The surrounding galaxy stays visible for context. This is a stock in a market, not a stock in isolation."*

---

### 40–55s — Navigate between stocks

**Action:** Click a second star in a different sector (e.g., JPM in Finance, or XOM in Energy).

> *"Select a different sector."*

Point out that the camera pivots smoothly to the new target without resetting.

> *"The camera moves to wherever you're looking — no hard resets."*

---

### 55–60s — Return to galaxy view

**Action:** Press Escape (or click empty space).

> *"Escape returns to the full view from wherever you are."*

Let the auto-rotation resume.

> *"Phase 1 is complete. Phase 2 will add real-time price correlations from a FastAPI backend — reordering stars based on how stocks actually move together."*

---

## Strongest Camera Angles

### Full galaxy — the establishing shot

**Position:** Default `[0, 28, 105]` with FOV 65. Slightly above the galactic plane.

This angle shows all five sector clusters simultaneously, makes the spiral arm structure legible, and positions the galactic core prominently. It's the best single frame for a thumbnail or opening shot.

### Close-in on a cluster — demonstrating scale

**How to reach it:** Click a large-cap star in Technology or Finance (the inner arms). The camera will stop ~30 units away.

From this distance the difference in star sizes (Large vs Mid vs Small Cap) is immediately apparent. The bloom effect is most visible here.

### Cross-sector shot

**How to reach it:** After selecting a Finance star, look diagonally across toward the Technology cluster. The paired arms facing each other creates a natural visual symmetry that photographs well.

### Low orbit of the galactic core

**How to reach it:** Manually drag the camera down (toward the galactic plane) and scroll in. The core bloom dominates and individual stars recede. Shows the scale contrast between the core and small-cap stars.

---

## Talking Points for Technical Interviewers

These are facts to have ready — use them if asked, not unprompted.

**On the rendering architecture:**
> "Rendering state is mutated imperatively through useFrame, bypassing React reconciliation entirely. At 60fps with 50 stars, that's the right tradeoff — React re-rendering all 50 meshes per frame for a 1.5% scale change would be wasteful."

**On the galaxy algorithm:**
> "Star positions are fully deterministic — given the same stock list, the galaxy is always identical. That's important: a recruiter can open the app on any machine and see the same galaxy I'm demoing."

**On the data design:**
> "The sector pairing isn't arbitrary. Technology and Finance are counter-cyclical — when one leads the market, the other often lags. Placing them on opposite spiral arms makes that relationship visible."

**On testing strategy:**
> "Three.js components are not unit-tested — WebGL doesn't run in jsdom. But the galaxy algorithm, PRNG, and stock data are fully tested in Node. The rendering layer is thin and verifiable by running the app. That's the boundary I drew."

**On Phase 2:**
> "The backend will fetch historical price correlations and feed them back into positioning. Stars that move together would cluster more tightly. The architecture already separates data from rendering, so adding that is a data pipeline problem, not a refactor."

---

## What Not to Say

- Don't apologise for the bundle size (288 KB gzipped is standard for Three.js).
- Don't describe it as "just a visualisation" — it's a data engineering and rendering systems project.
- Don't over-explain the maths. Show the structure, mention the algorithm exists, offer to go deeper if asked.
- Don't run through every stock or sector by name. One example per concept is enough.
