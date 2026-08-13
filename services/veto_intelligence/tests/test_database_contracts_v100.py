from __future__ import annotations

import re
import unittest
from pathlib import Path


REPOSITORY = Path(__file__).resolve().parents[3]


class DatabaseContractsV100Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.v81 = (REPOSITORY / "db/migrations/20260814_v81_decision_data_core.sql").read_text()
        cls.v82 = (REPOSITORY / "db/migrations/20260814_v82_outcome_core.sql").read_text()
        cls.v83 = (REPOSITORY / "db/migrations/20260814_v83_security_hardening.sql").read_text()
        cls.clickhouse = (
            REPOSITORY / "services/veto_intelligence/clickhouse/schema.sql"
        ).read_text()

    def test_control_plane_does_not_create_a_raw_tick_table(self) -> None:
        lowered = self.v81.lower()
        self.assertNotIn("create table if not exists veto.raw_observations", lowered)
        self.assertIn("create table if not exists veto.provider_licenses", lowered)
        self.assertIn("create table if not exists veto.background_jobs", lowered)

    def test_job_claim_limit_is_null_safe_and_bounded(self) -> None:
        self.assertIn(
            "limit greatest(1, least(coalesce(p_limit, 25), 100))",
            self.v81,
        )
        self.assertIn("for update skip locked", self.v81.lower())

    def test_browser_cannot_insert_a_computed_decision(self) -> None:
        normalized = re.sub(r"\s+", " ", self.v82.lower())
        self.assertIn("grant select on veto.decision_records to authenticated", normalized)
        self.assertNotIn(
            "grant select, insert on veto.decision_records to authenticated",
            normalized,
        )
        self.assertNotIn("create policy decision_owner_insert", normalized)

    def test_private_outcome_graph_is_rls_protected_and_append_only(self) -> None:
        for table in (
            "decision_records",
            "decision_factors",
            "decision_outcomes",
            "counterfactual_outcomes",
            "human_overrides",
            "decision_corrections",
        ):
            self.assertIn(f"alter table veto.{table} enable row level security", self.v82)
        for trigger in (
            "decision_records_immutable",
            "decision_factors_immutable",
            "decision_outcomes_immutable",
            "counterfactual_outcomes_immutable",
        ):
            self.assertIn(trigger, self.v82)

    def test_security_definer_paths_are_catalog_first(self) -> None:
        paths = re.findall(r"set search_path\s*=\s*([^;]+);", self.v83, flags=re.IGNORECASE)
        self.assertGreaterEqual(len(paths), 15)
        self.assertTrue(all(path.strip().startswith("pg_catalog") for path in paths))
        self.assertNotIn("pg_catalog, public, veto", self.v83)

    def test_raw_and_normalized_retries_are_eventually_deduplicated(self) -> None:
        for table in ("raw_observations", "normalized_observations"):
            match = re.search(
                rf"create table if not exists {table} \(.*?\)\s*engine = (\w+)",
                self.clickhouse,
                flags=re.DOTALL | re.IGNORECASE,
            )
            self.assertIsNotNone(match)
            self.assertEqual(match.group(1), "ReplacingMergeTree")


if __name__ == "__main__":
    unittest.main()
