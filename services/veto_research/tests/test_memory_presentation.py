import unittest
from veto_research.memory_presentation import project

class MemoryPresentationTests(unittest.TestCase):
    def test_projection_bound_and_identity(self):
        memory={"current_evidence_id":"a"*64,"observation_ms":1800000000000,
                "previous_memory_evidence_id":None,"active":[],"resolved_now":[]}
        result=project(memory,"a"*64,1800000000000)
        self.assertEqual(result["scope"],"CHECKPOINT_ONLY")
        self.assertFalse(result["historical_origins_independently_replayed"])
        with self.assertRaises(ValueError):
            project(memory,"b"*64,1800000000000)
        with self.assertRaises(ValueError):
            project(dict(memory,active=[{}]*26),"a"*64,1800000000000)
