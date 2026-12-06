import unittest
from veto_research.watch_terms import validate_active_terms

STEP = 3600000
END = 1800000000000 // STEP * STEP
MAX = 4102444800000


def watch(**changes):
    return {"direction": "UP", "confirmation": 110, "invalidation": 90,
            "last_observed_ms": END, "created_ms": END+1,
            "expires_ms": END+3*STEP, **changes}


class WatchTermsTests(unittest.TestCase):
    def test_valid_directions_and_later_checkpoint(self):
        for row in (watch(), watch(direction="DOWN", confirmation=90, invalidation=110),
                    watch(last_observed_ms=END+2*STEP), watch(created_ms=END+STEP-1)):
            validate_active_terms(row, STEP, MAX)

    def test_invalid_terms_fail_closed(self):
        for change in ({"direction":"BUY"}, {"confirmation":True}, {"invalidation":0},
                       {"confirmation":float("inf")}, {"confirmation":80},
                       {"direction":"DOWN"}, {"confirmation":90}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate_active_terms(watch(**change), STEP, MAX)

    def test_invalid_active_chronology(self):
        for change in ({"last_observed_ms":float(END)}, {"created_ms":True},
                       {"last_observed_ms":END+1}, {"expires_ms":END+3*STEP+1},
                       {"last_observed_ms":END+3*STEP}, {"created_ms":END+3*STEP},
                       {"expires_ms":END+25*STEP}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate_active_terms(watch(**change), STEP, MAX)

    def test_creation_cannot_postdate_next_unprocessed_close(self):
        for created in (END+STEP, END+2*STEP):
            with self.subTest(created=created), self.assertRaises(ValueError):
                validate_active_terms(watch(created_ms=created), STEP, MAX)
        validate_active_terms(watch(last_observed_ms=END+STEP, created_ms=END+1), STEP, MAX)

    def test_unbounded_integer_threshold_is_rejected_as_value_error(self):
        for key in ("confirmation", "invalidation"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_active_terms(watch(**{key: 10**400}), STEP, MAX)
