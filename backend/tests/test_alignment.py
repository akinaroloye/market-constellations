"""Procrustes alignment — the layout-stability engineering claim, tested.

The headline test is `test_alignment_reduces_series_displacement`: raw
per-window embeddings jump around; aligned ones barely move. That is the
whole point of the temporal engine.
"""

import numpy as np
import pytest

from market_pipeline.alignment import (
    align_series,
    apply_global_scale,
    orthogonal_procrustes_align,
    rms_radius,
)


def _points(n: int = 30, seed: int = 3) -> np.ndarray:
    rng = np.random.default_rng(seed)
    pts = rng.standard_normal((n, 3)) * 5.0
    return pts - pts.mean(axis=0)  # centered, so RMS comparisons are exact


def _random_rotation(seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    q, r = np.linalg.qr(rng.standard_normal((3, 3)))
    return q @ np.diag(np.sign(np.diag(r)))  # proper rotation


class TestOrthogonalProcrustes:
    def test_recovers_known_rotation(self):
        pts = _points()
        rotated = pts @ _random_rotation(7).T
        result = orthogonal_procrustes_align(pts, rotated)
        assert result.residual < 1e-10
        np.testing.assert_allclose(result.aligned, pts - pts.mean(0), atol=1e-8)

    def test_undoes_reflection(self):
        pts = _points()
        reflected = pts * np.array([1, 1, -1])  # improper (det -1)
        result = orthogonal_procrustes_align(pts, reflected)
        assert result.residual < 1e-10

    def test_removes_translation(self):
        pts = _points()
        shifted = pts + np.array([100.0, -50.0, 25.0])
        result = orthogonal_procrustes_align(pts, shifted)
        assert result.residual < 1e-10

    def test_does_not_rescale_preserves_contraction(self):
        """A uniformly shrunk frame must stay shrunk — Procrustes must not
        scale it back up, or contraction would be invisible."""
        pts = _points()
        shrunk = pts * 0.5
        result = orthogonal_procrustes_align(pts, shrunk)
        assert rms_radius(result.aligned) == pytest.approx(rms_radius(shrunk), rel=1e-9)
        assert rms_radius(result.aligned) < rms_radius(pts)

    def test_identical_inputs_zero_residual(self):
        pts = _points()
        assert orthogonal_procrustes_align(pts, pts.copy()).residual < 1e-12

    def test_shape_mismatch_raises(self):
        with pytest.raises(ValueError, match="shape mismatch"):
            orthogonal_procrustes_align(_points(10), _points(11))

    def test_deterministic(self):
        pts, rot = _points(), _points(seed=9)
        a = orthogonal_procrustes_align(pts, rot)
        b = orthogonal_procrustes_align(pts, rot)
        np.testing.assert_array_equal(a.aligned, b.aligned)


class TestAlignSeries:
    def test_alignment_reduces_series_displacement(self):
        """THE claim: a slowly-drifting structure, re-embedded with random
        rotations per frame, has huge frame-to-frame movement raw but tiny
        movement once aligned."""
        base = _points(n=40, seed=1)
        raw_frames, drift = [], base.copy()
        rng = np.random.default_rng(0)
        for k in range(12):
            drift = drift + rng.standard_normal(drift.shape) * 0.05  # gentle real change
            raw_frames.append(drift @ _random_rotation(100 + k).T)  # arbitrary rotation

        def total_displacement(frames):
            centered = [f - f.mean(0) for f in frames]
            return sum(
                np.linalg.norm(centered[i] - centered[i - 1])
                for i in range(1, len(centered))
            )

        aligned, residuals = align_series(raw_frames)
        assert total_displacement(aligned) < total_displacement(raw_frames) * 0.1
        assert residuals[0] == 0.0
        assert all(r >= 0 for r in residuals)

    def test_first_frame_is_anchor_unchanged(self):
        frames = [_points(seed=s) for s in range(5)]
        aligned, _ = align_series(frames)
        np.testing.assert_array_equal(aligned[0], frames[0])

    def test_deterministic(self):
        frames = [_points(seed=s) for s in range(6)]
        a, ra = align_series(frames)
        b, rb = align_series(frames)
        assert ra == rb
        for x, y in zip(a, b, strict=True):
            np.testing.assert_array_equal(x, y)

    def test_empty_series(self):
        assert align_series([]) == ([], [])


class TestGlobalScale:
    def test_median_frame_hits_target(self):
        frames = [_points(seed=s) for s in range(7)]
        scaled, factor = apply_global_scale(frames, 40.0)
        median_rms = float(np.median([rms_radius(f) for f in scaled]))
        assert median_rms == pytest.approx(40.0)
        assert factor > 0

    def test_preserves_relative_scale_between_frames(self):
        """One frame half the size of another must stay half the size."""
        big = _points(seed=2)
        small = big * 0.5
        scaled, _ = apply_global_scale([big, small], 40.0)
        assert rms_radius(scaled[1]) == pytest.approx(rms_radius(scaled[0]) * 0.5, rel=1e-9)

    def test_single_uniform_factor_applied(self):
        frames = [_points(seed=1), _points(seed=1) * 2.0]
        scaled, factor = apply_global_scale(frames, 40.0)
        np.testing.assert_allclose(scaled[0], frames[0] * factor)
        np.testing.assert_allclose(scaled[1], frames[1] * factor)
