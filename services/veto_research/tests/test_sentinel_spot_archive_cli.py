import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research import sentinel_spot_archive_cli as cli
import test_sentinel_spot_archive as archive_fixture

END = 1796464800000
NOW = END + 3000
ENV = {"VETO_SENTINEL_SPOT_QA_ENABLED": "true",
       "VETO_MARKET_BRIEF_SOURCE_APPROVED": "true"}


def fixture_envelope():
    case = archive_fixture.ArchiveTests()
    case.setUp()
    return case.run_flow()


class CliTests(unittest.TestCase):
    def invoke(self, env, args, side_effect=None):
        out = io.StringIO()
        with patch.dict(cli.os.environ, env, clear=True), patch.object(cli, "time", return_value=NOW/1000), \
                patch.object(cli, "load_indexed_flow", side_effect=side_effect, return_value=fixture_envelope()) as load, \
                redirect_stdout(out):
            code = cli.main(args)
        return code, out.getvalue(), load

    def test_default_off(self):
        code, out, load = self.invoke({}, ["BTCUSDT", str(END)])
        self.assertEqual((code, out), (2, ""))
        load.assert_not_called()

    def test_invalid_args_and_config(self):
        for env, args in ((ENV, ["BTCUSDT", str(END)]),
                          ({**ENV, "VETO_SENTINEL_SPOT_QA_GRANT": "bad json"}, ["BTCUSDT", str(END)]),
                          ({**ENV, "VETO_SENTINEL_SPOT_QA_GRANT": "{}"}, ["ETHUSDT", str(END+1)]),
                          ({**ENV, "VETO_SENTINEL_SPOT_QA_GRANT": "{}"}, ["BTCUSDT", str(END-3*cli.STEP)])):
            with self.subTest(args=args, env=env):
                code, out, load = self.invoke(env, args)
                self.assertIn(code, (2, 3))
                self.assertEqual(out, "")
                load.assert_not_called()

    def test_serialized_result(self):
        grant = {"rightsReceiptId": "fixture-only"}
        code, out, load = self.invoke({**ENV, "VETO_SENTINEL_SPOT_QA_GRANT": json.dumps(grant)}, ["BTCUSDT", str(END)])
        self.assertEqual(code, 0)
        load.assert_called_once_with("BTCUSDT", END, NOW, NOW, 2*cli.STEP, grant)
        result = json.loads(out)
        self.assertEqual(result["feature"]["buy"], 600)
        self.assertEqual(result["feature"]["sell"], 400)
        self.assertEqual(result["availabilityBasis"], "INDEX_FINISHED_AT_NOT_COMMIT_VISIBILITY")
        self.assertFalse(result["tradeAuthorized"])

    def test_allowlisted_failure_codes(self):
        for reason, expected in (("NO_COMPLETED_OBSERVATION",4),("RIGHTS_NOT_ADMITTED",5),("SOURCE_APPROVAL_REQUIRED",5),("unknown private detail",3)):
            with self.subTest(reason=reason):
                code, out, load = self.invoke({**ENV, "VETO_SENTINEL_SPOT_QA_GRANT": "{}"},
                                              ["BTCUSDT", str(END)], cli.ArchiveUnavailable(reason))
                self.assertEqual((code, out), (expected, ""))
                load.assert_called_once()

    def test_sanitized_failure(self):
        code, out, load = self.invoke({**ENV, "VETO_SENTINEL_SPOT_QA_GRANT": "{}"},
                                      ["BTCUSDT", str(END)], RuntimeError("secret fixture"))
        self.assertEqual((code, out), (3, ""))
        load.assert_called_once()


if __name__ == "__main__":
    unittest.main()
