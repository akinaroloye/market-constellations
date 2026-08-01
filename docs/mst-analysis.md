# MST structural analysis, canonical snapshot 2026-06-12

Project understanding reference, not shown in the UI. Derived from `backend/artifacts/snapshots/snapshot-2026-06-12-1b71fb393ff6.json`: 124 stars, 123 minimum spanning tree edges, 90 day window. Implied correlation from the Mantegna distance: rho = 1 minus d squared over 2.

**Headline validation:** 76 percent of MST edges (94 of 123) are within sector. The tree recovers the sector taxonomy without being told sectors exist. The 24 percent cross-sector edges are the interesting connective tissue.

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

The structural centers are cyclical and industrial connectors, not the mega caps. Apple, Microsoft, and Nvidia are all absent from this list. Home Depot is the single most central name, bridging consumer to materials, industrials, and real estate.

## Top 10 strongest cross-sector MST edges (29 of 123 total)

| Rank | Edge | rho | Sectors |
|---|---|---|---|
| 1 | HD to SHW | +0.56 | consumer to materials |
| 2 | DOW to OXY | +0.54 | materials to energy |
| 3 | FCX to TSLA | +0.53 | materials to technology |
| 4 | CAT to NEM | +0.52 | industrials to materials |
| 5 | CAT to TXN | +0.51 | industrials to technology |
| 6 | FCX to GS | +0.50 | materials to finance |
| 7 | AMD to NEM | +0.50 | technology to materials |
| 8 | GS to NVDA | +0.48 | finance to technology |
| 9 | HD to PSA | +0.48 | consumer to real estate |
| 10 | GE to HD | +0.45 | industrials to consumer |

These are the macro factor links: materials, industrials, and energy co-moving as a cyclical bloc, and GS to NVDA tying the AI trade to financial sector beta in this window. Freeport-McMoRan, a copper miner, is a notable cross-sector connector, appearing alongside Tesla, Goldman Sachs, and Newmont.

## Top 10 weakest bridge edges, the thinnest threads in the tree

| Rank | Edge | rho | Sectors |
|---|---|---|---|
| 1 | AMD to EA | +0.12 | technology / communications, cross sector |
| 2 | MA to NFLX | +0.21 | finance / communications, cross sector |
| 3 | CI to WELL | +0.26 | healthcare / real estate, cross sector |
| 4 | DG to TGT | +0.28 | consumer / consumer |
| 5 | APD to DOW | +0.29 | materials / materials |
| 6 | AIG to MET | +0.29 | finance / finance |
| 7 | PEP to WMT | +0.29 | consumer / consumer |
| 8 | EQIX to EXC | +0.30 | real estate / utilities, cross sector |
| 9 | MCD to PG | +0.32 | consumer / consumer |
| 10 | DIS to NKE | +0.32 | consumer / consumer |

AMD to EA, at rho plus 0.12, is the single weakest link in the entire tree. The whole gaming and communications corner of the universe attaches to the rest of the market through that one tenuous connection. Bridges like this are where the graph is most fragile, and where a small shift in correlation would most likely change the tree's shape.

## Node role classification

Each node's role is computed once in the backend and stored per star, so there is one definition of what counts as a hub used everywhere in the application:

- **hub**: MST degree of 5 or more
- **peripheral**: MST degree of exactly 1, a leaf of the tree
- **bridge**: incident to one of the longest, weakest edges in the tree (top decile by length), with degree between 2 and 4
- **normal**: everything else

Only the selected stock's own role and degree are surfaced in the UI, in the stock info panel. No global market facts are shown on the always visible metadata panel; that panel only ever displays values that come directly from the artifact's summary block.
