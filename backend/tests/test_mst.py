"""MST extraction — known-graph recovery, tree properties, determinism."""

import pandas as pd
import pytest

from market_pipeline.correlation import ledoit_wolf_correlation
from market_pipeline.distance import mantegna_distance
from market_pipeline.mst import MSTEdge, classify_nodes, extract_mst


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


class TestClassifyNodes:
    def test_degree_counts_incident_edges(self):
        # Star graph: HUB connects to L1..L4 (degree 4); leaves degree 1.
        edges = [MSTEdge("HUB", f"L{i}", 1.0) for i in range(1, 5)]
        s = classify_nodes(edges, ["HUB", "L1", "L2", "L3", "L4"])
        assert s["HUB"].degree == 4
        assert all(s[f"L{i}"].degree == 1 for i in range(1, 5))

    def test_hub_role_at_threshold(self):
        # Degree 5 -> hub; degree 4 -> not hub (but a leaf-rich star).
        edges = [MSTEdge("HUB", f"L{i}", 1.0) for i in range(1, 6)]
        s = classify_nodes(edges, ["HUB", *[f"L{i}" for i in range(1, 6)]])
        assert s["HUB"].role == "hub"
        assert s["HUB"].degree == 5

    def test_leaf_is_peripheral(self):
        edges = [MSTEdge("HUB", f"L{i}", 1.0) for i in range(1, 6)]
        s = classify_nodes(edges, ["HUB", *[f"L{i}" for i in range(1, 6)]])
        assert s["L1"].role == "peripheral"

    def test_bridge_node_incident_to_longest_edge(self):
        # A line A-B-C-D-E-F-G with one very long edge D-E. Interior nodes
        # have degree 2; D and E are incident to the longest edge → bridge.
        labels = ["A", "B", "C", "D", "E", "F", "G"]
        weights = [1.0, 1.0, 1.0, 9.0, 1.0, 1.0]  # D-E is the long bridge
        edges = [MSTEdge(labels[i], labels[i + 1], weights[i]) for i in range(6)]
        s = classify_nodes(edges, labels)
        assert s["D"].role == "bridge"
        assert s["E"].role == "bridge"
        # An interior node not on the long edge stays normal.
        assert s["B"].role == "normal"
        # Endpoints are leaves.
        assert s["A"].role == "peripheral"

    def test_every_ticker_classified(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        edges, _ = extract_mst(mantegna_distance(corr))
        tickers = list(corr.index)
        s = classify_nodes(edges, tickers)
        assert set(s) == set(tickers)
        for st in s.values():
            assert st.role in {"hub", "bridge", "peripheral", "normal"}
            assert st.degree >= 0

    def test_degree_sum_equals_twice_edges(self, block_returns):
        corr, _ = ledoit_wolf_correlation(block_returns)
        edges, _ = extract_mst(mantegna_distance(corr))
        s = classify_nodes(edges, list(corr.index))
        assert sum(st.degree for st in s.values()) == 2 * len(edges)
