import os
import unittest
from unittest.mock import patch

from veto_intelligence.config import load_config


class WorkerConfigTests(unittest.TestCase):
    def test_db_url_is_required(self):
        with patch.dict(os.environ,{"VETO_DB_URL":""},clear=False):
            with self.assertRaises(RuntimeError): load_config()

    def test_rejects_non_postgres_dsn(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"https://example.com"},clear=False):
            with self.assertRaises(RuntimeError): load_config()

    def test_normalizes_and_deduplicates_symbols(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_SYMBOLS":"btc, ETH,btc"},clear=False):
            cfg=load_config()
            self.assertEqual(cfg.symbols,("BTC","ETH"))

    def test_health_port_is_bounded(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_HEALTH_PORT":"80"},clear=False):
            with self.assertRaises(RuntimeError): load_config()

    def test_clickhouse_mode_requires_endpoint(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_RAW_STORE_MODE":"clickhouse","VETO_CLICKHOUSE_URL":""},clear=False):
            with self.assertRaises(RuntimeError): load_config()

    def test_no_history_mode_is_explicit_default(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_RAW_STORE_MODE":"none"},clear=False):
            cfg=load_config()
            self.assertEqual(cfg.raw_store_mode,"none")

    def test_no_history_mode_preserves_configured_aux_streams_for_runtime_degradation(self):
        with patch.dict(
            os.environ,
            {
                "VETO_DB_URL":"postgresql://localhost/db",
                "VETO_RAW_STORE_MODE":"none",
                "VETO_AUX_STREAM_VENUES":"binance,okx",
            },
            clear=False,
        ):
            cfg=load_config()
            self.assertEqual(cfg.raw_store_mode,"none")
            self.assertEqual(cfg.auxiliary_stream_venues,("binance","okx"))

    def test_fio_is_fail_closed_disabled_by_default(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_FIO_ENABLED":""},clear=False):
            cfg=load_config()
            self.assertFalse(cfg.fio_enabled)

    def test_fio_can_be_explicitly_enabled(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_FIO_ENABLED":"true"},clear=False):
            cfg=load_config()
            self.assertTrue(cfg.fio_enabled)

    def test_invalid_fio_boolean_rejected(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_FIO_ENABLED":"maybe"},clear=False):
            with self.assertRaises(RuntimeError): load_config()

    def test_personal_edge_is_disabled_by_default(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_PERSONAL_EDGE_ENABLED":""},clear=False):
            cfg=load_config()
            self.assertFalse(cfg.personal_edge_enabled)

    def test_personal_edge_requires_explicit_enablement(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_PERSONAL_EDGE_ENABLED":"true"},clear=False):
            cfg=load_config()
            self.assertTrue(cfg.personal_edge_enabled)

    def test_post_promotion_probation_is_disabled_by_default(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_POST_PROMOTION_PROBATION_ENABLED":""},clear=False):
            cfg=load_config()
            self.assertFalse(cfg.post_promotion_probation_enabled)

    def test_post_promotion_probation_requires_explicit_enablement(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_POST_PROMOTION_PROBATION_ENABLED":"true"},clear=False):
            cfg=load_config()
            self.assertTrue(cfg.post_promotion_probation_enabled)

    def test_strategy_lab_is_disabled_by_default(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_STRATEGY_LAB_ENABLED":""},clear=False):
            cfg=load_config()
            self.assertFalse(cfg.strategy_lab_enabled)

    def test_strategy_lab_requires_explicit_enablement(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_STRATEGY_LAB_ENABLED":"true"},clear=False):
            cfg=load_config()
            self.assertTrue(cfg.strategy_lab_enabled)

    def test_bot_autonomy_is_disabled_by_default(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_BOT_AUTONOMY_ENABLED":""},clear=False):
            cfg=load_config()
            self.assertFalse(cfg.bot_autonomy_enabled)

    def test_bot_autonomy_requires_explicit_enablement(self):
        with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_BOT_AUTONOMY_ENABLED":"true"},clear=False):
            cfg=load_config()
            self.assertTrue(cfg.bot_autonomy_enabled)

if __name__=="__main__": unittest.main()
