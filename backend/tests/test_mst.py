"""MST extraction — known-graph recovery, tree properties, determinism."""

import pandas as pd
import pytest

from market_pipeline.correlation import ledoit_wolf_correlation
from market_pipeline.distance import mantegna_distance
from market_pipeline.mst import extract_mst


def _distance(matrix: list[list[float]], labels: list[str]) -> pd.DataFrame:
    return pd.DataFrame(matrix, index=labels, columns=labels)


class TestKnownGraph:
    def test_recovers_path_graph(self):
        """A → B → C → D laid on a line: the MST is the obvious path,
        not the long shortcut edges."""
        # Distances along a line at positions 0,1,2,3.
        d = _distance(
            [
                [0.0, 1.0, 2.0, 3.0],
                [1.0, 0.0, 1.0, 2.0],
                [2.0, 1.0, 0.0, 1.0],
                [3.0, 2.0, 1.0, 0.0],
            ],
            ["A", "B", "C", "D"],
        )
        edges, _ = extract_mst(d)
        pairs = {(e.a, e.b) for e in edges}
        assert pairs == {("A", "B"), ("B", "C"), ("C", "D")}
        assert all(e.weight == 1.0 for e in edges)

    def test_picks_cheapest_connecting_edges(self):
        # Triangle where A-C is expensive; MST should drop it.
        d = _distance(
            [
                [0.0, 1.0, 5.0],
                [1.0, 0.0, 2.0],
                [5.0, 2.0, 0.0],
            ],
            ["A", "B", "C"],
        )
        edges, _ = extract_mst(d)
        pairs = {(e.a, e.b) for e in edges}
        assert pairs == {("A", "B"), ("B", "C")}  # not A-C


class TestTreeProperties:
    @pytest.fixture
    def block_mst(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        return extract_mst(mantegna_distance(corr))

    def test_exactly_n_minus_1_edges(self, block_mst, block_returns):
        edges, _ = block_mst
        assert len(edges) == block_returns.shape[1] - 1

    def test_spans_every_node(self, block_mst, block_returns):
        edges, _ = block_mst
        covered = {e.a for e in edges} | {e.b for e in edges}
        assert covered == set(block_returns.columns)

    def test_endpoints_sorted(self, block_mst):
        edges, _ = block_mst
        assert all(e.a < e.b for e in edges)

    def test_within_block_edges_dominate(self, block_mst):
        """Planted structure: the MST should connect mostly same-block
        pairs (A00-A01...) rather than cross-block."""
        edges, _ = block_mst
        within = sum(1 for e in edges if e.a[0] == e.b[0])
        assert within >= len(edges) * 0.7

    def test_diagnostics_consistent(self, block_mst, block_returns):
        edges, diag = block_mst
        assert diag.n_nodes == block_returns.shape[1]
        assert diag.n_edges == len(edges)
        assert diag.total_weight == pytest.approx(sum(e.weight for e in edges))
        assert diag.hub_degree >= 1


class TestDeterminism:
    def test_identical_inputs_identical_edges(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        d = mantegna_distance(corr)
        first, _ = extract_mst(d)
        second, _ = extract_mst(d)
        assert [(e.a, e.b, e.weight) for e in first] == [
            (e.a, e.b, e.weight) for e in second
        ]

    def test_edges_in_canonical_order(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        edges, _ = extract_mst(mantegna_distance(corr))
        keys = [(e.a, e.b) for e in edges]
        assert keys == sorted(keys)


class TestValidation:
    def test_single_node_raises(self):
        with pytest.raises(ValueError, match="at least 2"):
            extract_mst(_distance([[0.0]], ["A"]))

    def test_asymmetric_raises(self):
        d = _distance([[0.0, 1.0], [2.0, 0.0]], ["A", "B"])
        with pytest.raises(ValueError, match="symmetric"):
            extract_mst(d)

    def test_nonpositive_offdiagonal_raises(self):
        d = _distance([[0.0, 0.0], [0.0, 0.0]], ["A", "B"])
        with pytest.raises(ValueError, match="non-positive"):
            extract_mst(d)


class TestDiagnosticsDescribe:
    def test_describe_is_readable(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        _, diag = extract_mst(mantegna_distance(corr))
        text = diag.describe()
        assert "edges over" in text
        assert "hub" in text
        assert "bridge" in text
