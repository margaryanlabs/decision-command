import asyncio
import unittest

from veto_intelligence.promotion_review import decide_review, open_review


class PromotionReviewTests(unittest.TestCase):
    def test_open_requires_shadow_version(self):
        with self.assertRaises(ValueError):
            asyncio.run(open_review("postgres://unused","research-x","reviewer"))

    def test_open_requires_actor(self):
        with self.assertRaises(ValueError):
            asyncio.run(open_review("postgres://unused","shadow-x","  "))

    def test_decision_rejects_unknown_action(self):
        with self.assertRaises(ValueError):
            asyncio.run(decide_review("postgres://unused","00000000-0000-0000-0000-000000000000","PROMOTE","reviewer"))

    def test_approval_requires_rollback_plan(self):
        with self.assertRaises(ValueError):
            asyncio.run(decide_review("postgres://unused","00000000-0000-0000-0000-000000000000","APPROVE","reviewer"))

    def test_reject_requires_actor(self):
        with self.assertRaises(ValueError):
            asyncio.run(decide_review("postgres://unused","00000000-0000-0000-0000-000000000000","REJECT"," "))


if __name__ == "__main__":
    unittest.main()
