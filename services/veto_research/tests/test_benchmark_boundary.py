import unittest
from veto_research.benchmark_boundary import safe_attempt

class Boundary(unittest.TestCase):
    def test_valid(self):
        for value in ({}, {'state':'UNAVAILABLE'}, {'native':None}, {'native':{'payload':{'facts':{}}}}):
            self.assertEqual(safe_attempt(lambda: value), (value,None))
    def test_malformed(self):
        for value in (None, [], 42, {'native':[]}, {'native':{'payload':[]}}, {'native':{'payload':'bad'}}):
            self.assertEqual(safe_attempt(lambda: value), ({},'INVALID_RESULT'))
    def test_error(self):
        def broken(): raise RuntimeError('private data')
        self.assertEqual(safe_attempt(broken), ({},'PLANNER_ERROR'))
    def test_interruption_propagates(self):
        def interrupted(): raise KeyboardInterrupt()
        with self.assertRaises(KeyboardInterrupt): safe_attempt(interrupted)
    def test_arguments(self):
        self.assertEqual(safe_attempt(lambda x, *, locale:{'x':x,'locale':locale}, 3,locale='ru'), ({'x':3,'locale':'ru'},None))

if __name__ == '__main__': unittest.main()
