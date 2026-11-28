"""Synthetic checkpoint regression; no DB, raw provider or historical replay."""
import copy
import hashlib
import json
import unittest
from veto_research.memory_checkpoint import validate

STEP=3600000
END=1800000000000//STEP*STEP
TERMINAL=('CONFIRMED_CONDITION','INVALIDATED_CONDITION','EXPIRED_UNRESOLVED','INCONCLUSIVE_GAP','NO_DIRECTION')
CONTEXT={'instrument':'BTCUSDT','venue':'binance_us','market_type':'spot','timeframe':'1h','quote':'USDT'}


def scenario(origin,evidence,known=None):
    row={'origin_evidence_id':evidence,'origin_ms':origin,'known_at_ms':origin+100 if known is None else known,
         'expires_ms':origin+24*STEP,'direction':'UP','origin_close':100,'confirmation':110,'invalidation':90}
    row['id']=hashlib.sha256(json.dumps(row,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()).hexdigest()
    return row


FRESH=scenario(END,'a'*64)


def checkpoint():
    return {'version':'financial-memory-v1','context':CONTEXT,'current_evidence_id':'a'*64,
            'observation_ms':END,'coverage_start_ms':END-STEP,'previous_memory_evidence_id':'b'*64,
            'missing_hourly_observations':0,'previous_completion_ms':END-STEP+200,
            'active':[scenario(END-STEP,'b'*64),copy.deepcopy(FRESH)],'resolved_now':[],
            'counts_now':dict.fromkeys(TERMINAL,0)}


def outcome(memory,status,origin=END-STEP):
    prior=scenario(origin,'b'*64)
    memory['active']=[copy.deepcopy(FRESH)]
    memory['resolved_now']=[{'hypothesis_id':prior['id'],'origin_evidence_id':prior['origin_evidence_id'],
        'origin_ms':origin,'expires_ms':prior['expires_ms'],'direction':'UP','status':status,
        'evaluation_evidence_id':'a'*64,'evaluated_ms':END,'observed_close':100,'return_pct':0}]
    memory['counts_now']=dict.fromkeys(TERMINAL,0);memory['counts_now'][status]=1
    return memory


def check(memory):
    validate(memory,fresh=FRESH,flat_outcome=None,context=CONTEXT,terminal=TERMINAL,step=STEP,max_active=24)


class MemoryBoundaryTests(unittest.TestCase):
    def test_valid_active_and_legacy(self):
        check(checkpoint())
        m=checkpoint();m.update(previous_memory_evidence_id=None,coverage_start_ms=END,active=[copy.deepcopy(FRESH)],missing_hourly_observations=4)
        check(m)

    def test_no_history_without_prior_memory(self):
        m=checkpoint();m['previous_memory_evidence_id']=None
        with self.assertRaises(ValueError):check(m)

    def test_prior_cannot_be_current_identity(self):
        m=checkpoint();m['previous_memory_evidence_id']='a'*64
        with self.assertRaises(ValueError):check(m)

    def test_gap_or_late_publication_invalidates_old_active(self):
        for changes in ({'coverage_start_ms':END-2*STEP,'missing_hourly_observations':1},{'previous_completion_ms':END}):
            with self.subTest(changes=changes):
                m=checkpoint();m.update(changes)
                with self.assertRaises(ValueError):check(m)
                check(outcome(m,'INCONCLUSIVE_GAP',END-(m['missing_hourly_observations']+1)*STEP))

    def test_active_origin_rules(self):
        for changes in ({'known_at_ms':END},{'known_at_ms':END-2*STEP},{'confirmation':99},{'id':'f'*64}):
            with self.subTest(changes=changes):
                m=checkpoint();m['active'][0].update(changes)
                with self.assertRaises(ValueError):check(m)

    def test_gap_or_late_publication_cannot_confirm(self):
        for changes in ({'coverage_start_ms':END-2*STEP,'missing_hourly_observations':1},{'previous_completion_ms':END}):
            with self.subTest(changes=changes):
                m=outcome(checkpoint(),'CONFIRMED_CONDITION');m.update(changes)
                with self.assertRaises(ValueError):check(m)

    def test_terminal_horizon(self):
        m=outcome(checkpoint(),'EXPIRED_UNRESOLVED')
        with self.assertRaises(ValueError):check(m)
        m=outcome(checkpoint(),'EXPIRED_UNRESOLVED',END-24*STEP);m['coverage_start_ms']=END-24*STEP;check(m)
        m=outcome(checkpoint(),'CONFIRMED_CONDITION',END-25*STEP);m['coverage_start_ms']=END-25*STEP
        with self.assertRaises(ValueError):check(m)

    def test_gap_count_within_coverage(self):
        m=outcome(checkpoint(),'INCONCLUSIVE_GAP');m['missing_hourly_observations']=9
        with self.assertRaises(ValueError):check(m)


if __name__=='__main__':unittest.main()
