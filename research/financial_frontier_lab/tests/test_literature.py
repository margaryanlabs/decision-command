"""Bounded Crossref bibliographic candidates; mocked tests do not access internet."""
import io
import json
import tempfile
import unittest
from pathlib import Path
from research.financial_frontier_lab.literature import search_literature, save_literature


class Response:
    def __init__(self, payload):
        self.body = io.BytesIO(json.dumps(payload).encode())

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.body.close()

    def read(self, max_bytes=-1):
        return self.body.read(max_bytes)


class LiteratureTests(unittest.TestCase):
    def test_crossref_candidates_require_doi_title_and_remain_unverified(self):
        def fake_opener(request, timeout):
            self.assertEqual(request.get_method(), "GET")
            self.assertEqual(timeout, 20)
            self.assertIn("api.crossref.org/works", request.full_url)
            return Response({"message": {"items": [
                {"DOI": "10.1234/EXAMPLE", "title": ["Order-book dynamics"],
                 "type": "journal-article", "published": {"date-parts": [[2025, 3]]},
                 "container-title": ["Quantitative Finance"], "author": [
                     {"given": "Ada", "family": "Example"}]},
                {"DOI": "10.1234/EXAMPLE", "title": ["Duplicate"]},
                {"title": ["Missing DOI"]},
            ]}})
        result = search_literature("order book resilience", rows=3, opener=fake_opener)
        self.assertEqual(len(result["returned_candidates"]), 1)
        candidate = result["returned_candidates"][0]
        self.assertEqual(candidate["doi"], "10.1234/example")
        self.assertEqual(candidate["published_year"], 2025)
        self.assertFalse(candidate["full_text_read"])
        self.assertFalse(candidate["novelty_verified"])
        self.assertFalse(result["literature_exhaustive"])
        with tempfile.TemporaryDirectory() as folder:
            p = save_literature(Path(folder), result)
            self.assertEqual(p, save_literature(Path(folder), result))

    def test_invalid_queries_and_budget_fail_before_network(self):
        for query in ("few", "", "x" * 161, "valid query\nmalicious"):
            with self.subTest(query=query), self.assertRaises(ValueError):
                search_literature(query)
        with self.assertRaisesRegex(ValueError, "budget"):
            search_literature("order-book depletion", rows=30)


if __name__ == "__main__":
    unittest.main()
