from veto_intelligence.chatgpt_news_impact import assess_news_market_impact


def test_priced_in_news_has_lower_tradable_priority():
    fresh = assess_news_market_impact(
        headline="Unexpected policy change",
        source="official",
        affected_assets=["BTC"],
        novelty=1.0,
        credibility=1.0,
        surprise=1.0,
        directness=1.0,
        priced_in=0.0,
        persistence=0.8,
    )
    priced = assess_news_market_impact(
        headline="Unexpected policy change",
        source="official",
        affected_assets=["BTC"],
        novelty=1.0,
        credibility=1.0,
        surprise=1.0,
        directness=1.0,
        priced_in=1.0,
        persistence=0.8,
    )
    assert fresh["impact_priority_score"] > priced["impact_priority_score"]


def test_low_credibility_increases_uncertainty():
    weak = assess_news_market_impact(
        headline="Rumor",
        source="unverified account",
        affected_assets=["ETH"],
        novelty=0.8,
        credibility=0.1,
        surprise=0.9,
        directness=0.7,
        priced_in=0.1,
        persistence=0.5,
    )
    strong = assess_news_market_impact(
        headline="Official filing",
        source="regulator",
        affected_assets=["ETH"],
        novelty=0.8,
        credibility=1.0,
        surprise=0.9,
        directness=0.7,
        priced_in=0.1,
        persistence=0.5,
    )
    assert weak["uncertainty_score"] > strong["uncertainty_score"]
