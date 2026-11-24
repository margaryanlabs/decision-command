"""Restrict each specialist to its assigned evidence before model execution."""

_PREFIXES = {
    "investment": ("SEC_",),
    "digital_assets": ("CRYPTO_",),
    "portfolio_risk": ("RISK_",),
    "commodities": ("ENERGY_",),
    "equities": ("EQUITY_",),
}


def specialist_evidence(role, public):
    if role in ("challenger", "synthesizer"):
        return public
    observations = public["observations"]
    if role == "analyst":
        selected = [row for row in observations if row["id"] in ("MACRO", "RATES", "FX")]
    elif role == "geopolitics":
        selected = []
    elif role in _PREFIXES:
        selected = [row for row in observations if row["id"].startswith(_PREFIXES[role])]
    else:
        raise ValueError("UNKNOWN_COUNCIL_ROLE")
    return {"locale": public["locale"], "observations": selected,
            "geopolitics": public["geopolitics"] if role == "geopolitics" else
            {"status": "NOT_REQUESTED", "headlines": []}}
