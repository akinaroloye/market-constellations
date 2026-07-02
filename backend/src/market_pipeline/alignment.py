"""Orthogonal Procrustes alignment — the temporal engine's backbone.

Independent MDS embeddings of consecutive time windows are arbitrary up
to rotation AND reflection: animating them raw shows the whole galaxy
spinning and flipping, which is meaningless. This module removes that
arbitrariness so that motion during replay is genuine structural change.

For consecutive frames we solve the orthogonal Procrustes problem over
O(3) — rotation and reflection, but deliberately NOT scale. Scale is
preserved because a correlation spike shrinks all Mantegna distances, so
the embedded cloud genuinely contracts; normalising that away would hide
the single most important thing the replay shows.

    minimise ‖ current·R − reference ‖   over orthogonal R
    R = U·Vᵀ   where   currentᵀ·reference = U Σ Vᵀ   (SVD)

Determinism: SVD is deterministic, the chain order is fixed, so the whole
aligned series is reproducible.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass
class AlignmentResult:
    aligned: np.ndarray  # current, rotated/reflected onto the reference frame
    residual: float      # ‖aligned − reference‖ / ‖reference‖  (0 = identical)


def orthogonal_procrustes_align(
    reference: np.ndarray, current: np.ndarray
) -> AlignmentResult:
    """Align `current` onto `reference` (same points, same order) using an
    orthogonal transform — rotation and reflection only, no scaling.

    Both are centered first; translation is thus removed. Scale is left
    untouched so genuine contraction/expansion survives.
    """
    if reference.shape != current.shape:
        raise ValueError(
            f"shape mismatch: reference {reference.shape} vs current {current.shape}"
        )

    ref = reference - reference.mean(axis=0)
    cur = current - current.mean(axis=0)

    # R minimises ‖cur·R − ref‖ over orthogonal matrices (reflection allowed).
    u, _, vt = np.linalg.svd(cur.T @ ref)
    rotation = u @ vt
    aligned = cur @ rotation

    ref_norm = float(np.linalg.norm(ref))
    residual = float(np.linalg.norm(aligned - ref) / ref_norm) if ref_norm > 0 else 0.0
    return AlignmentResult(aligned=aligned, residual=residual)


def align_series(frames: list[np.ndarray]) -> tuple[list[np.ndarray], list[float]]:
    """Chain-align a whole series to its first frame.

    Frame 0 is the anchor (already canonically oriented by the caller).
    Each subsequent frame is aligned to the ALREADY-ALIGNED previous frame,
    which gives the smoothest possible adjacent motion — what animation
    needs. Returns (aligned_frames, residuals) where residuals[0] == 0.
    """
    if not frames:
        return [], []

    aligned = [frames[0]]
    residuals = [0.0]
    for current in frames[1:]:
        result = orthogonal_procrustes_align(aligned[-1], current)
        aligned.append(result.aligned)
        residuals.append(result.residual)
    return aligned, residuals


def rms_radius(positions: np.ndarray) -> float:
    """Root-mean-square distance of points from the origin."""
    return float(np.sqrt(np.mean(np.sum(positions**2, axis=1))))


def apply_global_scale(
    frames: list[np.ndarray], target_rms_radius: float
) -> tuple[list[np.ndarray], float]:
    """Scale every frame by ONE factor so the median frame sits at the
    target RMS radius.

    A single shared scale (not per-frame) is essential: it keeps the
    series in a sensible camera frame while preserving the *relative*
    contraction and expansion between frames. Returns (scaled, factor).
    """
    if not frames:
        return [], 1.0
    reference = float(np.median([rms_radius(f) for f in frames]))
    if reference == 0.0:
        raise ValueError("degenerate series: all frames collapse to the origin")
    factor = target_rms_radius / reference
    return [f * factor for f in frames], factor
