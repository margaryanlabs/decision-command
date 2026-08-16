from decimal import Decimal

from veto_intelligence.cross_asset_change_impact_preflight import ArchitectureSnapshot, ProposedArchitectureChange, assess_change_impact
from veto_intelligence.cross_asset_change_execution_gate import ValidationEvidence, StressEvidence, gate_architecture_change


def snap():
    return ArchitectureSnapshot('s1','p1','st1','d1','c1',Decimal('1.0'),'proof1')


def change(**kw):
    base = dict(
        change_id='c1', kind='ADD_PROVIDER', description='x',
        projected_provider_topology_hash='p1', projected_strategy_universe_hash='st1',
        projected_dependency_graph_hash='d1', projected_context_schema_hash='c1',
        projected_total_risk_weight=Decimal('1.0'))
    base.update(kw)
    return ProposedArchitectureChange(**base)


def test_no_material_change_allows():
    r = assess_change_impact(snap(), change())
    assert r.decision == 'ALLOW'
    assert not r.invalidates_existing_proof


def test_new_unvalidated_provider_requires_shadow():
    r = assess_change_impact(snap(), change(projected_provider_topology_hash='p2', introduces_unvalidated_provider=True))
    assert r.decision == 'SHADOW_VALIDATE'
    assert 'PROVIDER_LOSS' in r.required_stress_scenarios
    assert 'PROVIDER_SHADOW_VALIDATION' in r.required_shadow_validations


def test_dependency_graph_change_requires_root_and_propagation_stress():
    r = assess_change_impact(snap(), change(kind='DEPENDENCY_GRAPH_CHANGE', projected_dependency_graph_hash='d2'))
    assert r.decision == 'RESTRESS_REQUIRED'
    assert set(r.required_stress_scenarios) == {'ROOT_REFUTED','PROPAGATION_BREAK'}


def test_large_risk_growth_blocks_preflight():
    r = assess_change_impact(snap(), change(kind='RISK_ENVELOPE_CHANGE', projected_total_risk_weight=Decimal('1.25')))
    assert r.decision == 'BLOCK'


def test_execution_requires_all_shadow_and_stress_evidence():
    p = assess_change_impact(snap(), change(projected_provider_topology_hash='p2', introduces_unvalidated_provider=True))
    d = gate_architecture_change(p, [], [])
    assert d.decision == 'RESEARCH_ONLY'

    vals = [ValidationEvidence('v1','PROVIDER_SHADOW_VALIDATION',True,3,True)]
    d2 = gate_architecture_change(p, vals, [])
    assert d2.decision == 'RESTRESS_ONLY'

    stress = [StressEvidence('PROVIDER_LOSS',True,True)]
    d3 = gate_architecture_change(p, vals, stress)
    assert d3.decision == 'APPLY'


def test_bad_provenance_does_not_satisfy_requirements():
    p = assess_change_impact(snap(), change(projected_provider_topology_hash='p2', introduces_unvalidated_provider=True))
    vals = [ValidationEvidence('v1','PROVIDER_SHADOW_VALIDATION',True,5,False)]
    stress = [StressEvidence('PROVIDER_LOSS',True,False)]
    d = gate_architecture_change(p, vals, stress)
    assert d.decision == 'RESEARCH_ONLY'
