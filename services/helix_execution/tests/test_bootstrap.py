"""Local, no-network checks for secure HELIX worker bootstrap."""
import os
import unittest
from unittest.mock import MagicMock, patch

from helix_execution import bootstrap


class TestSecureBootstrap(unittest.TestCase):
    def test_missing_admin_credentials_fails_closed(self):
        with patch.dict(os.environ, {"VETO_HELIX_WORKER_PASSWORD": "x"*40}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "SECRETS_MISSING"):
                bootstrap.main()

    def test_wrong_database_fails_before_migration(self):
        fake = MagicMock()
        fake.execute.return_value.fetchone.return_value = ("unexpected_db",)
        client = MagicMock()
        client.__enter__.return_value = fake
        with patch.dict(os.environ, {
            "VETO_HELIX_DATABASE_ADMIN_URL": "postgresql://admin@db/other",
            "VETO_HELIX_WORKER_PASSWORD": "x"*40
        }, clear=True), patch.object(bootstrap.psycopg,"connect",return_value=client), \
             patch.object(bootstrap.os,"execve") as launch:
            with self.assertRaisesRegex(RuntimeError, "WRONG_PROJECT"):
                bootstrap.main()
            launch.assert_not_called()

    def test_owner_secret_removed_before_worker_exec(self):
        fake = MagicMock()
        fake.execute.return_value.fetchone.return_value = (bootstrap.EXPECTED_DB,)
        client = MagicMock()
        client.__enter__.return_value = fake
        env = {
            "VETO_HELIX_DATABASE_ADMIN_URL": "postgresql://admin:private@db/veto_helix_execution_live",
            "VETO_HELIX_WORKER_PASSWORD": "another-long-secret-string-with-more-than-28-chars",
            "VETO_HELIX_LIVE_DISPATCH_ALLOWED": "false",
            "VETO_HELIX_RECOVERY_ENABLED": "false",
        }
        with patch.dict(os.environ, env, clear=True), \
            patch.object(bootstrap.psycopg,"connect",return_value=client) as connect, \
            patch.object(bootstrap,"_schema_bootstrap"), \
            patch.object(bootstrap,"_runtime_role"), \
            patch.object(bootstrap,"_has_function",return_value=True), \
            patch.object(bootstrap,"conninfo_to_dict",return_value={"host":"db","dbname":bootstrap.EXPECTED_DB}), \
            patch.object(bootstrap,"make_conninfo",return_value="host=db dbname=live user=restricted"), \
            patch.object(bootstrap.os,"execve") as launch:
            bootstrap.main()
            self.assertEqual(connect.call_count, 2)
            env_out = launch.call_args.args[2]
            self.assertNotIn("VETO_HELIX_DATABASE_ADMIN_URL",env_out)
            self.assertNotIn("VETO_HELIX_WORKER_PASSWORD",env_out)
            self.assertEqual(env_out["VETO_HELIX_EXECUTION_DATABASE_URL"],
                             "host=db dbname=live user=restricted")
            self.assertEqual(env_out["VETO_HELIX_LIVE_DISPATCH_ALLOWED"],"false")
            self.assertEqual(launch.call_args.args[1][-1],"helix_execution.spot")


if __name__ == "__main__":
    unittest.main()
