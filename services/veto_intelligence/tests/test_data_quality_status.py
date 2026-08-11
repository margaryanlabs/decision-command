import unittest

from veto_intelligence.data_quality import DataQualityScore


def quality(score:float,status:str,*,freshness:float=100,time_integrity:float=100)->DataQualityScore:
    return DataQualityScore(
        score=score,
        status=status,
        freshness_score=freshness,
        time_integrity_score=time_integrity,
        book_sanity_score=100,
        depth_score=100,
        venue_coverage_score=100,
        consensus_score=100,
        trade_order_score=100,
        reasons=[],
    )


class DataQualityGateMappingTests(unittest.TestCase):
    def test_gate_mapping(self):
        good=quality(90,"GOOD")
        degraded=quality(60,"DEGRADED",freshness=75,time_integrity=70)
        invalid=quality(20,"INVALID",freshness=0,time_integrity=0)
        self.assertEqual(good.execution_gate,"PASS")
        self.assertEqual(degraded.execution_gate,"REVIEW")
        self.assertEqual(invalid.execution_gate,"VETO")


if __name__=="__main__": unittest.main()
