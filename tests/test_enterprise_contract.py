from services.veto_intelligence.veto_intelligence.enterprise_contract import ContractScope, build_entitlements


def scope(**overrides):
    base=dict(users=5,accounts=2,assets=6,modules=("decision_firewall","financial_intelligence"),api_requests_per_minute=120,support_tier="ENTERPRISE",audit_rights=True)
    base.update(overrides)
    return ContractScope(**base)


def test_unsigned_contract_is_not_active():
    result=build_entitlements(scope(),contract_signed=False,security_review_passed=True,data_rights_verified=True)
    assert result.contract_state=="PENDING_CONTRACT"
    assert result.live_execution_allowed is False


def test_security_gate_blocks_activation():
    result=build_entitlements(scope(),contract_signed=True,security_review_passed=False,data_rights_verified=True)
    assert result.contract_state=="PENDING_SECURITY"


def test_data_rights_gate_blocks_activation():
    result=build_entitlements(scope(),contract_signed=True,security_review_passed=True,data_rights_verified=False)
    assert result.contract_state=="PENDING_DATA_RIGHTS"


def test_fully_reviewed_contract_can_activate_without_live_execution():
    result=build_entitlements(scope(),contract_signed=True,security_review_passed=True,data_rights_verified=True,live_execution_requested=True)
    assert result.contract_state=="ACTIVE"
    assert result.live_execution_allowed is False
    assert "live_execution_requires_separate_execution_agreement" in result.reasons


def test_unknown_modules_are_not_entitled():
    result=build_entitlements(scope(modules=("decision_firewall","magic_alpha")),contract_signed=True,security_review_passed=True,data_rights_verified=True)
    assert result.allowed_modules==("decision_firewall",)
    assert any(x.startswith("unknown_modules:") for x in result.reasons)
