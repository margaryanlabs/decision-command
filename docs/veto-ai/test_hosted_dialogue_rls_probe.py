import unittest
from hosted_dialogue_rls_probe import inspect

IDENTITY = ('veto_genesis_accept', 'veto_genesis_api_login', 'veto_research_api')
ROLE = (*IDENTITY[:2], True, False)
TABLE = (True, False, True, False, True)
POLICIES = [('dialogue_owner', 'PERMISSIVE', 'ALL', '{veto_research_api}',
             "actor::text = current_setting('genesis.actor', true)",
             "actor::text = current_setting('genesis.actor', true)")]


class Cursor:
    def __init__(self, value):
        self.value = value

    def fetchone(self):
        return self.value

    def fetchall(self):
        return self.value


class Connection:
    def __init__(self, role=ROLE, table=TABLE, policies=POLICIES):
        self.responses = [None, None, role, table, policies]
        self.calls = []

    def execute(self, sql, args=()):
        normalized = ' '.join(sql.lower().split())
        self.calls.append((normalized, args))
        return Cursor(self.responses.pop(0))


class ProbeTests(unittest.TestCase):
    def test_metadata_only_and_no_release_claim(self):
        conn = Connection()
        receipt = inspect(conn, *IDENTITY)
        self.assertEqual(receipt['result'], 'METADATA_CAPTURED_REVIEW_REQUIRED')
        self.assertEqual(receipt['commercial_release'], 'HOLD')
        self.assertEqual(receipt['two_account_acceptance'], 'NOT_RUN')
        self.assertTrue(receipt['rls_active_for_runtime'])
        self.assertFalse(receipt['rls_forced'])
        self.assertEqual((receipt['user_rows_read'], receipt['writes']), (0, 0))
        self.assertEqual(conn.calls[0][0], 'set transaction read only')
        self.assertEqual(conn.calls[1][0], "set local statement_timeout = '5s'")
        self.assertEqual(conn.calls[2][1], (IDENTITY[2],))
        for query, _ in conn.calls[2:]:
            self.assertTrue(query.startswith('select '))
            self.assertNotIn('from genesis.ai_dialogue_turns', query)
        self.assertEqual(receipt['policies'][0]['using'], POLICIES[0][4])

    def test_wrong_database_login_group_or_privilege(self):
        for role in [('other', ROLE[1], True, False), (ROLE[0], 'other', True, False),
                     (ROLE[0], ROLE[1], False, False), (ROLE[0], ROLE[1], True, True)]:
            with self.subTest(role=role):
                conn = Connection(role=role)
                with self.assertRaisesRegex(RuntimeError, '^DB_ROLE$'):
                    inspect(conn, *IDENTITY)
                self.assertEqual(len(conn.calls), 3)

    def test_missing_table(self):
        with self.assertRaisesRegex(RuntimeError, '^DIALOGUE_TABLE_MISSING$'):
            inspect(Connection(table=None), *IDENTITY)

    def test_rls_disabled_inactive_owner_or_read_denied(self):
        for i in (0, 2, 3, 4):
            table = list(TABLE)
            table[i] = not table[i]
            with self.subTest(table=table):
                conn = Connection(table=tuple(table))
                with self.assertRaisesRegex(RuntimeError, '^RLS_RUNTIME_BOUNDARY$'):
                    inspect(conn, *IDENTITY)
                self.assertEqual(len(conn.calls), 4)

    def test_no_policies(self):
        with self.assertRaisesRegex(RuntimeError, '^DIALOGUE_POLICIES_MISSING$'):
            inspect(Connection(policies=[]), *IDENTITY)

    def test_permissive_policy_is_not_misreported_as_isolation(self):
        receipt = inspect(Connection(policies=[('unsafe', 'PERMISSIVE', 'ALL', '{public}', 'true', 'true')]), *IDENTITY)
        self.assertEqual(receipt['result'], 'METADATA_CAPTURED_REVIEW_REQUIRED')
        self.assertEqual(receipt['policies'][0]['using'], 'true')
        self.assertEqual(receipt['commercial_release'], 'HOLD')


if __name__ == '__main__':
    unittest.main()
