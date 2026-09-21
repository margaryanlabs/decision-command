from __future__ import annotations

import re
import unittest
from pathlib import Path


class ClickHouseSchemaCompatibilityTests(unittest.TestCase):
    def test_datetime64_ttl_expressions_are_cast_to_datetime(self):
        schema_path = Path(__file__).resolve().parents[1] / "clickhouse" / "schema.sql"
        schema = schema_path.read_text(encoding="utf-8")
        ttl_lines = [line.strip() for line in schema.splitlines() if line.strip().lower().startswith("ttl ")]
        self.assertTrue(ttl_lines)
        for line in ttl_lines:
            self.assertRegex(
                line,
                re.compile(r"^ttl\s+toDateTime\([a-z_]+\)\s*\+\s*interval\s+\d+\s+day\s+delete;$", re.I),
                msg=f"DateTime64 TTL must cast to DateTime for ClickHouse 24.8 compatibility: {line}",
            )


if __name__ == "__main__":
    unittest.main()
