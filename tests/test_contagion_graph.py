from services.veto_intelligence.veto_intelligence.contagion_graph import build_contagion_graph
from services.veto_intelligence.veto_intelligence.factor_mapper import map_factors
from services.veto_intelligence.veto_intelligence.fund_stress import StressPosition, StressScenario


def test_shared_factor_creates_cross_position_contagion_path():
    positions = (
        StressPosition("a", "trend", "BTC", 300_000, map_factors("BTC").exposures, 0.01, 1.0),
        StressPosition("b", "equity", "MSTR", 300_000, map_factors("MSTR").exposures, 0.02, 1.3),
    )
    scenario = StressScenario("CRYPTO", {"BTC_BETA": -0.12}, liquidity_shock=0.02, margin_shock=0.05)
    graph = build_contagion_graph(positions, scenario)
    assert any("BTC_BETA" in path for path in graph.critical_paths)
    assert any(edge.kind == "LIQUIDITY_AMPLIFICATION" for edge in graph.edges)
    assert any(edge.kind == "MARGIN_AMPLIFICATION" for edge in graph.edges)
