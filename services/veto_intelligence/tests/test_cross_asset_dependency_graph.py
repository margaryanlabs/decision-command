import unittest
from decimal import Decimal

from veto_intelligence.cross_asset_dependency_graph import (
    DependencyEdge,
    DependencyGraph,
    DependencyPolarity,
    Shock,
)


class CrossAssetDependencyGraphTests(unittest.TestCase):
    def test_first_and_second_order_propagation(self) -> None:
        graph = DependencyGraph(
            (
                DependencyEdge("DXY", "BTC", Decimal("0.8"), DependencyPolarity.NEGATIVE),
                DependencyEdge("BTC", "ETH", Decimal("0.7"), DependencyPolarity.POSITIVE),
            )
        )
        impacts = graph.propagate(Shock("DXY", Decimal("1")), max_depth=2)
        by_node = {(row.node, row.depth): row for row in impacts}
        self.assertEqual(by_node[("BTC", 1)].impact, Decimal("-0.8"))
        self.assertEqual(by_node[("ETH", 2)].impact, Decimal("-0.56"))

    def test_opposite_polarity_flips_sign(self) -> None:
        graph = DependencyGraph(
            (
                DependencyEdge("REAL_YIELDS", "GOLD", Decimal("0.6"), DependencyPolarity.NEGATIVE),
            )
        )
        impacts = graph.propagate(Shock("REAL_YIELDS", Decimal("-1")))
        self.assertEqual(impacts[0].impact, Decimal("0.6"))

    def test_duplicate_edges_fail_closed(self) -> None:
        with self.assertRaises(ValueError):
            DependencyGraph(
                (
                    DependencyEdge("A", "B", Decimal("0.5"), DependencyPolarity.POSITIVE),
                    DependencyEdge("A", "B", Decimal("0.4"), DependencyPolarity.NEGATIVE),
                )
            )

    def test_cycles_do_not_reenter_existing_path(self) -> None:
        graph = DependencyGraph(
            (
                DependencyEdge("A", "B", Decimal("0.8"), DependencyPolarity.POSITIVE),
                DependencyEdge("B", "A", Decimal("0.8"), DependencyPolarity.POSITIVE),
            )
        )
        impacts = graph.propagate(Shock("A", Decimal("1")), max_depth=4)
        self.assertEqual([row.node for row in impacts], ["B"])


if __name__ == "__main__":
    unittest.main()
