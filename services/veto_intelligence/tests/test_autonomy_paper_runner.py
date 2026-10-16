import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.autonomy_paper_runner import (
    build_persisted_cycle_intent,
    effective_execution_policy,
    governed_paper_lineage_vetoes,
    _daily_paper_notional,
)
from veto_intelligence.execution_control import ExecutionMode, ExecutionPolicy, evaluate_execution_intent


class AutonomyPaperRunnerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 29, 3, 0, tzinfo=timezone.utc)
        self.base_policy = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=False,
            maximum_order_notional_usd=1_000.0,
            maximum_daily_notional_usd=5_000.0,
            minimum_decision_confidence=70.0,
            maximum_execution_cost_bps=15.0,
            minimum_fill_ratio=0.99,
        )

    def _intent(self, *, cycle_mode="EXECUTION_AGENT", final_state="READY", agent_state="READY", json_text=False):
        order = {
            "state": "READY",
            "side": "BUY",
            "entry": 100_000.0,
            "notional_usd": 500.0,
        }
        agent = {"state": agent_state}
        if json_text:
            order = '{"state":"READY","side":"BUY","entry":100000.0,"notional_usd":500.0}'
            agent = f'{{"state":"{agent_state}"}}'
        return build_persisted_cycle_intent(
            autonomy_cycle_id="00000000-0000-0000-0000-000000000101",
            symbol="BTC-USDT-PERP",
            final_state=final_state,
            cycle_mode=cycle_mode,
            algorithmic_order=order,
            execution_agent=agent,
            admission_confidence=0.82,
            admission_event_ts=self.now - timedelta(seconds=5),
            admission_expires_at=self.now + timedelta(seconds=20),
            execution_state="ROUTE",
            routable_notional_usd=500.0,
            execution_cost_bps=8.0,
        )

    def test_ready_cycle_can_pass_only_when_both_authorities_allow_paper(self) -> None:
        policy = effective_execution_policy(
            self.base_policy,
            cycle_mode="EXECUTION_AGENT",
            current_bot_mode="EXECUTION_AGENT",
            bot_kill_switch=False,
        )
        result = evaluate_execution_intent(self._intent(), policy, now=self.now)
        self.assertEqual(result.mode, ExecutionMode.PAPER)
        self.assertTrue(result.executable)
        self.assertEqual(result.approved_notional_usd, 500.0)

    def test_persisted_jsonb_text_decodes_without_losing_ready_state(self) -> None:
        policy = effective_execution_policy(
            self.base_policy,
            cycle_mode="EXECUTION_AGENT",
            current_bot_mode="EXECUTION_AGENT",
            bot_kill_switch=False,
        )
        result = evaluate_execution_intent(self._intent(json_text=True), policy, now=self.now)
        self.assertTrue(result.executable)

    def test_server_mode_change_reengages_kill_switch(self) -> None:
        policy = effective_execution_policy(
            self.base_policy,
            cycle_mode="EXECUTION_AGENT",
            current_bot_mode="SIGNAL_ONLY",
            bot_kill_switch=False,
        )
        result = evaluate_execution_intent(self._intent(), policy, now=self.now)
        self.assertFalse(result.executable)
        self.assertIn("global kill switch is engaged", result.reasons)

    def test_execution_agent_cycle_requires_persisted_agent_ready(self) -> None:
        policy = effective_execution_policy(
            self.base_policy,
            cycle_mode="EXECUTION_AGENT",
            current_bot_mode="EXECUTION_AGENT",
            bot_kill_switch=False,
        )
        result = evaluate_execution_intent(self._intent(agent_state="WAIT"), policy, now=self.now)
        self.assertFalse(result.executable)
        self.assertIn("decision state WAIT is not execution-eligible", result.reasons)

    def test_expired_admission_is_blocked_even_when_cycle_was_ready(self) -> None:
        intent = build_persisted_cycle_intent(
            autonomy_cycle_id="00000000-0000-0000-0000-000000000102",
            symbol="BTC-USDT-PERP",
            final_state="READY",
            cycle_mode="ALGORITHMIC_PAPER",
            algorithmic_order={"state":"READY","side":"BUY","entry":100000.0,"notional_usd":500.0},
            execution_agent=None,
            admission_confidence=82.0,
            admission_event_ts=self.now - timedelta(minutes=1),
            admission_expires_at=self.now - timedelta(seconds=1),
            execution_state="ROUTE",
            routable_notional_usd=500.0,
            execution_cost_bps=8.0,
        )
        policy = effective_execution_policy(
            self.base_policy,
            cycle_mode="ALGORITHMIC_PAPER",
            current_bot_mode="ALGORITHMIC_PAPER",
            bot_kill_switch=False,
        )
        result = evaluate_execution_intent(intent, policy, now=self.now)
        self.assertFalse(result.executable)
        self.assertIn("decision has expired", result.reasons)

    def test_shadow_policy_never_creates_paper_authority(self) -> None:
        shadow = ExecutionPolicy(
            mode=ExecutionMode.SHADOW,
            kill_switch=False,
            maximum_order_notional_usd=1_000.0,
            maximum_daily_notional_usd=5_000.0,
            minimum_decision_confidence=70.0,
            maximum_execution_cost_bps=15.0,
            minimum_fill_ratio=0.99,
        )
        policy = effective_execution_policy(
            shadow,
            cycle_mode="ALGORITHMIC_PAPER",
            current_bot_mode="ALGORITHMIC_PAPER",
            bot_kill_switch=False,
        )
        result = evaluate_execution_intent(
            self._intent(cycle_mode="ALGORITHMIC_PAPER"),
            policy,
            now=self.now,
        )
        self.assertTrue(result.executable)
        self.assertEqual(result.mode, ExecutionMode.SHADOW)


class GovernedPaperLineageTests(unittest.TestCase):
    def valid(self, side="BUY"):
        short = side=="SELL"
        return dict(
            cycle_direction="SHORT" if short else "LONG",
            private_admission_action="ENTER_SHORT" if short else "ENTER_LONG",
            private_admission_direction="short" if short else "long",
            allocation_state="REDUCE",
            execution_state="ROUTE",
            algorithmic_order=dict(
                state="READY",side=side,entry=100.0,
                stop=102.0 if short else 98.0,
                target=95.0 if short else 105.0,
                notional_usd=500.0,
            ),
        )

    def test_legitimate_long_and_short_share_same_risk_lineage(self):
        self.assertEqual(governed_paper_lineage_vetoes(**self.valid()),())
        self.assertEqual(governed_paper_lineage_vetoes(**self.valid("SELL")),())

    def test_direction_mismatch_never_becomes_paper_fill(self):
        v=self.valid("SELL")
        v["private_admission_action"]="ENTER_LONG"
        v["cycle_direction"]="LONG"
        errors=governed_paper_lineage_vetoes(**v)
        self.assertIn("GOVERNED_ADMISSION_ACTION_MISMATCH",errors)
        self.assertIn("GOVERNED_CYCLE_DIRECTION_MISMATCH",errors)

    def test_reverse_stops_cannot_pass_same_governance_gate(self):
        v=self.valid("SELL")
        v["algorithmic_order"]["stop"]=99
        v["algorithmic_order"]["target"]=101
        self.assertIn(
            "GOVERNED_PROTECTION_GEOMETRY_INVALID",
            governed_paper_lineage_vetoes(**v),
        )

    def test_missing_route_or_risk_approval_fails_closed(self):
        v=self.valid()
        v["allocation_state"]="WAIT"
        v["execution_state"]="VETO"
        errors=governed_paper_lineage_vetoes(**v)
        self.assertIn("GOVERNED_ALLOCATION_NOT_APPROVED",errors)
        self.assertIn("GOVERNED_EXECUTION_NOT_ROUTABLE",errors)

    def test_no_admission_snapshot_cannot_make_ready_trade(self):
        v=self.valid()
        v["private_admission_action"]=None
        self.assertIn(
            "GOVERNED_ADMISSION_ACTION_MISMATCH",
            governed_paper_lineage_vetoes(**v),
        )


class PaperBudgetIsolationTests(unittest.IsolatedAsyncioTestCase):
    async def test_daily_paper_risk_budget_requires_owner_id(self):
        class Conn:
            async def fetchval(self,*args):
                self.args=args
                return 350.0
        conn=Conn()
        owner="a34921a1-1133-436e-8e0a-4abacb94e110"
        now=datetime(2026,10,16,tzinfo=timezone.utc)
        value=await _daily_paper_notional(conn,now,owner)
        self.assertEqual(value,350.0)
        self.assertIn("user_id=$2::uuid",conn.args[0])
        self.assertEqual(conn.args[2],owner)
        with self.assertRaises(ValueError):
            await _daily_paper_notional(conn,now,"")


if __name__ == "__main__":
    unittest.main()
