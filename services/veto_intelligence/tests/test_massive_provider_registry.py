from veto_intelligence.provider_registry import IntegrationState, ProviderRegistry


def test_massive_provider_is_implemented_but_not_implicitly_live() -> None:
    provider = ProviderRegistry().get("massive")
    assert provider.state is IntegrationState.IMPLEMENTED
    assert provider.quality_tier == "licensed"
    assert provider.adapter == "MassiveMarketDataClient"
    assert provider.license.redistribution_allowed is False


def test_massive_provider_registry_requires_true_activation_flags() -> None:
    registry = ProviderRegistry()
    disabled = {
        "VETO_MASSIVE_ENABLED": "false",
        "MASSIVE_API_KEY": "server-only-test-key",
        "VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED": "false",
        "VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED": "false",
    }
    assert "massive" not in {provider.provider_id for provider in registry.enabled(disabled)}

    enabled = {
        **disabled,
        "VETO_MASSIVE_ENABLED": "true",
        "VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED": "true",
        "VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED": "true",
    }
    assert "massive" in {provider.provider_id for provider in registry.enabled(enabled)}
