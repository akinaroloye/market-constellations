# MST Structural Analysis — canonical snapshot 2026-06-12

Project-understanding reference (not shown in the UI). Derived from
`backend/artifacts/snapshots/snapshot-2026-06-12-a0ee34ad708f.json`:
124 stars, 123 MST edges, 90-day window. Implied correlation from the
Mantegna distance: ρ = 1 − d²/2.

**Headline validation:** 76% of MST edges (94/123) are within-sector —
the tree recovers the sector taxonomy without being told sectors exist.
The 24% cross-sector edges are the interesting connective tissue.

## Top 10 hubs by MST degree

| Rank | Ticker | Degree | Sector | Name |
|---|---|---|---|---|
| 1 | HD | 7 | consumer | Home Depot |
| 2 | CAT | 6 | industrials | Caterpillar |
| 3 | COF | 6 | finance | Capital One |
| 4 | EOG | 5 | energy | EOG Resources |
| 5 | GE | 5 | industrials | GE Aerospace |
| 6 | GS | 5 | finance | Goldman Sachs |
| 7 | AMD | 4 | technology | Advanced Micro Devices |
| 8 | AMGN | 4 | healthcare | Amgen |
| 9 | BAC | 4 | finance | Bank of America |
| 10 | FCX | 4 | materials | Freeport-McMoRan |

The structural centers are cyclical/industrial connectors, **not** the
mega-caps (AAPL, MSFT, NVDA are absent). Home Depot is the single most
central name, bridging consumer → materials/industrials/real estate.

## Top 10 strongest cross-sector MST edges (29 of 123 total)

| Rank | Edge | ρ | Sectors |
|---|---|---|---|
| 1 | HD–SHW | +0.56 | consumer ↔ materials |
| 2 | DOW–OXY | +0.54 | materials ↔ energy |
| 3 | FCX–TSLA | +0.53 | materials ↔ technology |
| 4 | CAT–NEM | +0.52 | industrials ↔ materials |
| 5 | CAT–TXN | +0.51 | industrials ↔ technology |
| 6 | FCX–GS | +0.50 | materials ↔ finance |
| 7 | AMD–NEM | +0.50 | technology ↔ materials |
| 8 | GS–NVDA | +0.48 | finance ↔ technology |
| 9 | HD–PSA | +0.48 | consumer ↔ real_estate |
| 10 | GE–HD | +0.45 | industrials ↔ consumer |

These are the "macro factor" links — materials/industrials/energy
co-moving as a cyclical bloc, and GS–NVDA tying the AI trade to financial
beta. FCX (copper) is a notable cross-sector connector (TSLA, GS, NEM).

## Top 10 weakest bridge edges (the thinnest threads in the tree)

| Rank | Edge | ρ | Sectors |
|---|---|---|---|
| 1 | AMD–EA | +0.12 | technology / communications (cross) |
| 2 | MA–NFLX | +0.21 | finance / communications (cross) |
| 3 | CI–WELL | +0.26 | healthcare / real_estate (cross) |
| 4 | DG–TGT | +0.28 | consumer / consumer |
| 5 | APD–DOW | +0.29 | materials / materials |
| 6 | AIG–MET | +0.29 | finance / finance |
| 7 | PEP–WMT | +0.29 | consumer / consumer |
| 8 | EQIX–EXC | +0.30 | real_estate / utilities (cross) |
| 9 | MCD–PG | +0.32 | consumer / consumer |
| 10 | DIS–NKE | +0.32 | consumer / consumer |

AMD–EA (ρ+0.12) is the single weakest link — the entire gaming /
communications corner attaches to the rest of the market through one
tenuous AMD thread. These bridges are where the galaxy is most fragile.

## Classification used by the UI

Per-node role (computed in the backend, stored per star):
- **hub** — MST degree ≥ 5
- **peripheral** — MST degree == 1 (a leaf)
- **bridge** — incident to a top-decile-longest edge, degree 2–4 (a weak connector; e.g. AMD)
- **normal** — otherwise

Only the selected stock's own role/degree is surfaced (in StockInfo);
no global market facts on the always-visible metadata panel.
