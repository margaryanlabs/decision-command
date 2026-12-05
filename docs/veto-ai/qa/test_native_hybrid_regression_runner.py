import contextlib
import io
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import run_native_hybrid_regression as gate


class RunnerTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.previous = Path.cwd()
        os.chdir(self.root)
        self.addCleanup(os.chdir, self.previous)
        self.git("init", "-q")
        for name in (*gate.REQUIRED_PYTHON, gate.COVERAGE_TEST, *gate.NODE_TESTS):
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("# fixture\n" if name.endswith(".py") else "// fixture\n")
        self.git("add", ".")
        self.git("-c", "user.name=QA", "-c", "user.email=qa@example.invalid", "commit", "-qm", "fixture")
        self.sha = gate.git(self.root, "rev-parse", "HEAD")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True, capture_output=True)

    def test_clean_exact_checkout_and_command_coverage(self):
        for mode in ("python", "node"):
            gate.verify_checkout(self.root, self.sha, mode)
        self.assertEqual(len(gate.commands("python")), 2)
        self.assertIn(Path(gate.COVERAGE_TEST).name, gate.commands("python")[1][1])
        self.assertEqual(set(gate.commands("node")[0][1][3:]), set(gate.NODE_TESTS))

    def test_wrong_sha_and_dirty_checkout_rejected(self):
        with self.assertRaisesRegex(ValueError, "revision mismatch"):
            gate.verify_checkout(self.root, "f" * 40, "python")
        (self.root / gate.COVERAGE_TEST).write_text("# modified\n")
        with self.assertRaisesRegex(ValueError, "clean"):
            gate.verify_checkout(self.root, self.sha, "python")
        self.git("checkout", "--", gate.COVERAGE_TEST)
        (self.root / "shadow.py").write_text("# untracked\n")
        with self.assertRaisesRegex(ValueError, "clean"):
            gate.verify_checkout(self.root, self.sha, "node")

    def test_committed_missing_suite_is_rejected(self):
        self.git("rm", gate.COVERAGE_TEST)
        self.git("-c", "user.name=QA", "-c", "user.email=qa@example.invalid", "commit", "-qm", "remove suite")
        with self.assertRaisesRegex(ValueError, "missing test"):
            gate.verify_checkout(self.root, gate.git(self.root, "rev-parse", "HEAD"), "python")

    def test_child_failure_stops_and_never_emits_pass(self):
        # Test the control flow, not the real product suite.
        with patch.object(gate, "verify_checkout"), patch.object(gate, "git", return_value=str(self.root)), \
                patch.object(gate.subprocess, "run", side_effect=subprocess.CalledProcessError(7, ["fixture"])) as run, \
                contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(gate.main([self.sha, "python"]), 1)
            self.assertEqual(run.call_count, 1)
            self.assertNotIn("REGRESSION_PASS", out.getvalue())

    def test_success_keeps_commercial_hold_and_sanitizes_env(self):
        with patch.dict(os.environ, {"VETO_RESEARCH_DATABASE_URL": "fixture-not-a-secret"}), \
                patch.object(gate, "verify_checkout"), patch.object(gate, "git", return_value=str(self.root)), \
                patch.object(gate.subprocess, "run") as run, contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(gate.main([self.sha, "python"]), 0)
            self.assertEqual(run.call_count, 2)
            for call in run.call_args_list:
                self.assertNotIn("VETO_RESEARCH_DATABASE_URL", call.kwargs["env"])
                self.assertTrue(call.kwargs["check"])
            self.assertIn("commercial_release=HOLD", out.getvalue())
