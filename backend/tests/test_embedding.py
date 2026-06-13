"""Embedding — planted-geometry recovery, determinism, canonical orientation.

The planted-geometry test is the core honesty check: generate known 3D
points, compute their exact distances, embed, and require the layout to
be recovered up to the symmetries embedding cannot determine.
"""

import numpy as np
import pandas as pd
import pytest
from scipy.spatial import procrustes
from scipy.spatial.distance import pdist, squareform

from market_pipeline.correlation import ledoit_wolf_correlation
from market_pipeline.distance import mantegna_distance
from market_pipeline.embedding import (
    canonical_orientation,
    embed_distances,
    kruskal_stress_1,
)


def _planted_points(n: int = 25, seed: int = 13) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return rng.standard_normal((n, 3)) * 5.0


def _distance_frame(points: np.ndarray) -> pd.DataFrame:
    labels = [f"P{i:02d}" for i in range(points.shape[0])]
    return pd.DataFrame(squareform(pdist(points)), index=labels, columns=labels)


class TestPlantedGeometry:
    def test_recovers_known_3d_configuration(self):
        """Distances from real 3D points must embed back to (a rotation/
        reflection/scaling of) those points: Procrustes disparity ~ 0."""
        points = _planted_points()
        positions, diagnostics = embed_distances(_distance_frame(points), seed=42)
        _, _, disparity = procrustes(points, positions.to_numpy())
        assert disparity < 0.01
        assert diagnostics.stress_1 < 0.05

    def test_exact_distances_give_near_zero_stress(self):
        points = _planted_points(n=15, seed=99)
        _, diagnostics = embed_distances(_distance_frame(points), seed=42)
        assert diagnostics.stress_1 < 0.02

    def test_correlated_blocks_land_closer_than_uncorrelated(self, block_returns):
        """End-to-end through the math stages: planted correlation blocks
        must become spatial clusters."""
        corr, _ = ledoit_wolf_correlation(block_returns)
        positions, _ = embed_distances(mantegna_distance(corr), seed=42)
        coords = positions.to_numpy()
        tickers = list(positions.index)
        within, across = [], []
        for i in range(len(tickers)):
            for j in range(i + 1, len(tickers)):
                d = np.linalg.norm(coords[i] - coords[j])
                (within if tickers[i][0] == tickers[j][0] else across).append(d)
        assert np.mean(within) < np.mean(across)


class TestDeterminism:
    def test_identical_runs_produce_identical_positions(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        distance = mantegna_distance(corr)
        first, _ = embed_distances(distance, seed=42)
        second, _ = embed_distances(distance, seed=42)
        pd.testing.assert_frame_equal(first, second)

    def test_different_seeds_may_differ_but_stress_comparable(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        distance = mantegna_distance(corr)
        _, d1 = embed_distances(distance, seed=42)
        _, d2 = embed_distances(distance, seed=1234)
        assert d1.stress_1 == pytest.approx(d2.stress_1, abs=0.05)


class TestCanonicalOrientation:
    def test_centered_at_origin(self):
        oriented = canonical_orientation(_planted_points() + 100.0, 40.0)
        np.testing.assert_allclose(oriented.mean(axis=0), 0.0, atol=1e-9)

    def test_rms_radius_matches_target(self):
        oriented = canonical_orientation(_planted_points(), 40.0)
        rms = np.sqrt(np.mean(np.sum(oriented**2, axis=1)))
        assert rms == pytest.approx(40.0)

    def test_idempotent(self):
        once = canonical_orientation(_planted_points(), 40.0)
        twice = canonical_orientation(once, 40.0)
        np.testing.assert_allclose(once, twice, atol=1e-8)

    def test_removes_rotation(self):
        points = _planted_points()
        rng = np.random.default_rng(5)
        # Build a random proper rotation via QR.
        q, r = np.linalg.qr(rng.standard_normal((3, 3)))
        q *= np.sign(np.diag(r))
        rotated = points @ q.T
        a = canonical_orientation(points, 40.0)
        b = canonical_orientation(rotated, 40.0)
        np.testing.assert_allclose(a, b, atol=1e-6)

    def test_degenerate_input_raises(self):
        with pytest.raises(ValueError, match="degenerate"):
            canonical_orientation(np.zeros((10, 3)), 40.0)


class TestValidationAndDiagnostics:
    def test_too_few_points_raises(self):
        frame = _distance_frame(_planted_points(n=3))
        with pytest.raises(ValueError, match="at least 4"):
            embed_distances(frame, dimensions=3)

    def test_stress_1_zero_for_perfect_fit(self):
        points = _planted_points(n=10)
        distances = squareform(pdist(points))
        assert kruskal_stress_1(distances, points) == pytest.approx(0.0)

    def test_describe_reports_quality_label(self):
        points = _planted_points(n=15, seed=3)
        _, diagnostics = embed_distances(_distance_frame(points), seed=42)
        assert "good" in diagnostics.describe()
        assert "stress-1" in diagnostics.describe()

    def test_positions_frame_has_xyz_columns_and_ticker_index(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        positions, _ = embed_distances(mantegna_distance(corr))
        assert list(positions.columns) == ["x", "y", "z"]
        assert list(positions.index) == list(block_returns.columns)
