"""Market Constellations Phase 2A — correlation-driven galaxy pipeline.

Transforms historical stock prices into deterministic 3D galaxy snapshots:

    prices -> log returns -> Ledoit-Wolf shrunk correlation
           -> Mantegna distance -> SMACOF 3D embedding -> snapshot artifact

Every stage returns a diagnostic report so failures are explainable
without a debugger.
"""

__version__ = "0.1.0"
