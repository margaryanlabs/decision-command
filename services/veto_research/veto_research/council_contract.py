"""Canonical evidence group order shared by council request validation."""
BASE_IDS = ("MACRO", "RATES", "FX")
SEC_IDS = ("SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN")
CRYPTO_IDS = ("CRYPTO_CLOSE", "CRYPTO_RETURN20", "CRYPTO_VOL20")
RISK_IDS = ("RISK_CORRELATION20", "RISK_DRAWDOWN20", "RISK_STRESS", "RISK_CONCENTRATION")
ENERGY_IDS = ("ENERGY_SPOT", "ENERGY_RETURN20", "ENERGY_RANGE20")
EQUITY_IDS = ("EQUITY_CLOSE", "EQUITY_RETURN20", "EQUITY_DRAWDOWN20")
ALL_IDS = BASE_IDS + SEC_IDS + CRYPTO_IDS + RISK_IDS + ENERGY_IDS + EQUITY_IDS
MAX_OBSERVATIONS = len(ALL_IDS)


def valid_observation_layout(ids):
    """Optional groups are all-or-none, ordered; risk requires crypto."""
    received = tuple(ids)
    return any(received == BASE_IDS + sec + crypto + risk + energy + equity
               for sec in ((), SEC_IDS)
               for crypto, risk in (((), ()), (CRYPTO_IDS, ()), (CRYPTO_IDS, RISK_IDS))
               for energy in ((), ENERGY_IDS)
               for equity in ((), EQUITY_IDS))
