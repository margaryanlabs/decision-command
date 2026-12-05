"""Additive isolated QA runner; dependencies and network isolation are external prerequisites."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

PYTHON_TEST_DIR = "services/veto_research/tests"
COVERAGE_TEST = "docs/veto-ai/qa/test_native_hybrid_coverage.py"
NODE_TESTS = (
    "docs/veto-ai/native_reply_parity.test.mjs",
    "tests/veto-ai-pair-citation.test.mjs",
    "tests/veto-belief-evidence-boundary.test.mjs",
    "tests/veto-claim-boundary.test.mjs",
    "tests/veto-copilot-action-boundary.test.mjs",
    "tests/veto-copilot-approval-lifecycle.test.mjs",
    "tests/veto-copilot-point-boundary.test.mjs",
    "tests/veto-knowledge-memory-boundary.test.mjs",
    "tests/veto-knowledge-memory-summary.test.mjs",
    "tests/veto-mcp-expiry-boundary.test.mjs",
    "tests/veto-native-entitlement-boundary.test.mjs",
    "tests/veto-portfolio-exposure-boundary.test.mjs",
    "tests/veto-portfolio-growth-factor.test.mjs",
    "tests/veto-portfolio-research-reconciliation.test.mjs",
    "tests/veto-portfolio-simulation-boundary.test.mjs",
    "tests/veto-portfolio-stress-precision.test.mjs",
    "tests/veto-rebalance-cash-boundary.test.mjs",
    "tests/veto-synapse-gateway.test.mjs",
    "tests/veto-uhi-founder.test.mjs",
    "tests/veto-uhi-membership.test.mjs",
    "tests/veto-uhi-native-request.test.mjs",
    "tests/veto-uhi-pack-evidence.test.mjs",
    "tests/veto-uhi-pack-merchant.test.mjs",
    "tests/veto-uhi-pack-payment.test.mjs",
    "tests/veto-uhi-pack-runtime.test.mjs",
    "tests/veto-uhi-pack-settlement.test.mjs",
    "tests/veto-uhi-payment-proof.test.mjs",
    "tests/veto-uhi-recovery.test.mjs",
    "tests/veto-uhi-wallet-view.test.mjs",
    "tests/veto-uhi-wallet.test.mjs",
)
REQUIRED_PYTHON = tuple(f"{PYTHON_TEST_DIR}/{name}.py" for name in (
    "test_unified_dialogue", "test_unified_runtime", "test_report_integrity",
    "test_benchmark_protocol", "test_native_reply_contract", "test_reply_missing_evidence",
))


def git(root, *args):
    return subprocess.check_output(["git", *args], cwd=root, text=True).strip()


def verify_checkout(root, expected, mode):
    if not re.fullmatch(r"[a-f0-9]{40}", expected) or mode not in ("python", "node"):
        raise ValueError("invalid QA invocation")
    if git(root, "rev-parse", "HEAD") != expected:
        raise ValueError("checkout revision mismatch")
    # Untracked files could shadow imports or introduce unreviewed tests.
    if git(root, "status", "--porcelain", "--untracked-files=all"):
        raise ValueError("checkout must be clean")
    required = (*REQUIRED_PYTHON, COVERAGE_TEST) if mode == "python" else NODE_TESTS
    for name in required:
        if not (root / name).is_file():
            raise ValueError("missing test: " + name)
        git(root, "ls-files", "--error-unmatch", "--", name)


def commands(mode):
    if mode == "python":
        # Retain the existing CI discovery scope and run the separately located G2 test.
        return (("python_full_discovery", [sys.executable, "-m", "unittest", "discover", "-s", PYTHON_TEST_DIR, "-v"]),
                ("native_hybrid_coverage", [sys.executable, "-m", "unittest", "discover", "-s", str(Path(COVERAGE_TEST).parent), "-p", Path(COVERAGE_TEST).name, "-v"]))
    return (("node_native_hybrid_regressions", ["node", "--experimental-strip-types", "--test", *NODE_TESTS]),)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("expected_sha")
    parser.add_argument("mode", choices=("python", "node"))
    args = parser.parse_args(argv)
    try:
        root = Path(git(Path.cwd(), "rev-parse", "--show-toplevel"))
        verify_checkout(root, args.expected_sha, args.mode)
        with TemporaryDirectory(prefix="veto-native-hybrid-qa-") as home:
            env = {"PATH": os.environ["PATH"], "HOME": home, "CI": "true",
                   "PYTHONPATH": str(root / "services/veto_research"), "PYTHON": sys.executable}
            for stage, command in commands(args.mode):
                print(f"NATIVE_HYBRID_START sha={args.expected_sha} stage={stage}", flush=True)
                subprocess.run(command, cwd=root, env=env, check=True)
                print(f"NATIVE_HYBRID_PASS sha={args.expected_sha} stage={stage}", flush=True)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"NATIVE_HYBRID_HOLD: {exc}", file=sys.stderr)
        return 1
    print(f"NATIVE_HYBRID_REGRESSION_PASS sha={args.expected_sha} mode={args.mode} commercial_release=HOLD")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
