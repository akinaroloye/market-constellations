# Demo script

## Format

A 60 to 90 second live demo or screen recording. The visual does the work. Narration should be sparse and confident. The centerpiece is the temporal replay, not the static view, so do not spend the whole demo on the resting galaxy.

---

## Recommended script (75 seconds)

### 0 to 5 seconds, opening shot

**State:** Default view, Measured mode, auto-rotating, nothing selected.

Let it run for three to five seconds before saying anything.

> "This is Market Constellations. Every star is a real stock. Position is not designed, it comes from a correlation pipeline running on real market data."

### 5 to 15 seconds, the Designed to Measured toggle

**Action:** Click the DESIGNED / MEASURED toggle.

> "This is what an artist would draw." (toggle to Designed) "This is what the data actually says." (toggle back to Measured) "Everything you're about to see comes from the second one."

This is the single fastest way to establish that the layout is computed, not decorated.

### 15 to 45 seconds, the replay

**Action:** Press play on the timeline. Let it run at the default speed, or click the COVID bookmark directly.

> "This is a weekly replay of the market from 2019 to today, about 390 frames. Watch what happens going into 2020."

As the COVID period plays or the bookmark lands:

> "The whole galaxy contracts. That is not an animation effect, that is every stock's correlation to every other stock moving toward one at the same time. Diversification disappearing, rendered as geometry."

Mention, if there is time:

> "Playback speed adapts to the data. It slows down through periods like this one and moves faster through calm periods, using the same weekly resolution the whole way through. Nothing here is faked to look dramatic."

### 45 to 65 seconds, selection and the local neighborhood

**Action:** Click a well known, highly connected stock. Home Depot (HD) is the strongest choice: it is the single most structurally central stock in the universe by minimum spanning tree degree, and that fact surprises almost everyone.

> "Click any stock to focus on it."

Let the camera settle.

> "The camera frames the stock and its whole correlation neighborhood, not just the stock in isolation. These are its strongest real connections, named here, and pulsing in the scene so you can see exactly which star each name refers to."

> "Home Depot is the most structurally connected stock in this universe. Not Apple, not Nvidia. That's not a guess, it falls directly out of the minimum spanning tree."

### 65 to 75 seconds, close

**Action:** Press Escape.

> "Escape returns to the overview from wherever you are, camera included."

> "Every number on screen, the correlation, the shrinkage estimate, the embedding distortion, comes from a tested Python pipeline and is published in a content hashed artifact. The frontend never computes any of it. It only renders what was already proven."

---

## Strongest camera moments

### The opening overview

Default camera position, Measured mode, idle. Shows the full correlation derived shape of the market in one frame. This is the best single image for a thumbnail.

### The COVID contraction

Scrub or play through March 2020. The visible shrinkage of the whole point cloud is the most striking single moment the project produces, and it requires no staging: it is the raw output of the pipeline.

### A focused hub

Select Home Depot, Caterpillar, or Capital One, the three strongest hubs in the current universe. The neighborhood framing keeps the star and its entire local network in frame at once, which is the clearest illustration of what selection is for.

### The Designed to Measured cut

Toggling back and forth once, slowly, communicates the entire thesis of the project in about six seconds: this is not an artist's galaxy, it is a measurement.

---

## Talking points for technical interviewers

Facts to have ready. Offer them if asked, do not recite them unprompted.

**On the alignment problem.**
"Independent embeddings of consecutive time windows are only defined up to rotation and reflection, so animating them directly produces a galaxy that spins for no reason. I align each week to the previous week with orthogonal Procrustes analysis, solving for rotation and reflection but deliberately not scale, so real market contraction stays visible instead of being normalized away. Combined with warm starting each week's embedding from the last, that took the frame to frame jitter from clearly chaotic to smooth, with motion concentrated where the market actually moved."

**On the correlation estimator.**
"With about 120 assets and a 90 day window, the sample correlation matrix is not even guaranteed to be full rank. I use Ledoit-Wolf shrinkage instead of plain Pearson correlation, and I publish the estimated shrinkage intensity in every artifact so the estimation choice is visible rather than assumed."

**On the rendering architecture.**
"During replay, the playhead lives in a mutable ref advanced inside a single Three.js render loop, not in React state. Every star, the edges, and the camera read from one shared position buffer. There are zero per-frame React re-renders during playback."

**On honesty in the data.**
"The 3D embedding of the real market carries a Kruskal stress of about 0.27. That means real correlation structure is higher dimensional than three dimensions can represent without distortion. I publish that number in the artifact instead of hiding it. The embedding preserves which stocks cluster together, not their exact distances, and I say so."

**On the compute and render boundary.**
"The frontend never computes a correlation, a distance, or a spanning tree. Everything statistical happens once, in Python, gets tested, and gets hashed into an artifact. When I needed the minimum spanning tree for the constellation lines, I computed it in the backend from the true distance matrix, specifically so it would not be an approximation drawn from the already lossy 3D coordinates."

**On testing strategy.**
"Three.js components are not unit tested, because jsdom cannot run WebGL and a mock would not test anything real. Everything beneath that boundary is tested, all the interpolation math, the interaction logic, and every backend statistical stage, including planted ground truth tests where a synthetic dataset with a known answer has to come back out correctly."

---

## What not to say

- Do not apologize for the bundle size. A few megabytes gzipped is normal for Three.js plus a full historical dataset, and the tradeoff is a fully static, serverless deployment.
- Do not call it "just a visualization." It is a data engineering and quantitative methods project with a rendering layer on top.
- Do not over-explain the mathematics unprompted. State that the method exists and is a published technique, then go deeper only if asked.
- Do not claim the tool would replace a professional's real workflow. Its value is making correlation structure and regime change intuitive and visible, not competing with a trading desk.
