import unittest

from veto_intelligence.data_quality import DataQualityScore


class DataQualityGateMappingTests(unittest.TestCase):
    def test_gate_mapping(self):
        good=DataQualityScore(90,"GOOD",100,100,100,100,100,100,[])
        degraded=DataQualityScore(60,"DEGRADED",75,100,65,60,45,80,[])
        invalid=DataQualityScore(20,"INVALID",0,100,100,100,100,100,[])
        self.assertEqual(good.execution_gate,"PASS")
        self.assertEqual(degraded.execution_gate,"REVIEW")
        self.assertEqual(invalid.execution_gate,"VETO")


if __name__=="__main__": unittest.main()
