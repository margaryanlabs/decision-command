import unittest
from hosted_dialogue_grants_probe import inspect_grants, INSERT, UPDATE, READ

class Cursor:
    def __init__(self, value): self.value=value
    def fetchone(self): return self.value
    def fetchall(self): return self.value

class Conn:
    def __init__(self, table=(True,False,False,False), columns=None):
        self.responses=[table, columns if columns is not None else [
            (c, True, c in INSERT, c in UPDATE, False) for c in sorted(READ)]]
        self.queries=[]
    def execute(self, query):
        self.queries.append(query)
        return Cursor(self.responses.pop(0))

class GrantsTests(unittest.TestCase):
    def test_exact_contract(self):
        c=Conn(); r=inspect_grants(c)
        self.assertEqual(r['result'],'PASS')
        self.assertEqual(r['commercial_release'],'HOLD')
        self.assertEqual((r['user_rows_read'],r['writes']),(0,0))
        self.assertTrue(all(q.strip().lower().startswith('select ') for q in c.queries))
        self.assertTrue(all('from genesis.ai_dialogue_turns' not in q.lower() for q in c.queries))
    def test_immutable_actor_and_identifiers(self):
        for field in INSERT | {'reservation_id','created_at'}:
            rows=[(c,True,c in INSERT,c in UPDATE or c==field,False) for c in READ]
            r=inspect_grants(Conn(columns=rows))
            self.assertEqual(r['result'],'HOLD')
            self.assertIn(field,r['excess_write_or_reference']['update'])
    def test_insert_server_managed_fields_denied(self):
        for field in READ-INSERT:
            rows=[(c,True,c in INSERT or c==field,c in UPDATE,False) for c in READ]
            self.assertEqual(inspect_grants(Conn(columns=rows))['result'],'HOLD')
    def test_table_privileges(self):
        for t in [(False,False,False,False),(True,True,False,False),(True,False,True,False),(True,False,False,True)]:
            self.assertEqual(inspect_grants(Conn(table=t))['result'],'HOLD')
    def test_missing_required_grants(self):
        for field,i in [('actor',1),('question',2),('reply',3)]:
            rows=[]
            for c in READ:
                row=[c,True,c in INSERT,c in UPDATE,False]
                if c==field: row[i]=False
                rows.append(tuple(row))
            self.assertEqual(inspect_grants(Conn(columns=rows))['result'],'HOLD')
    def test_extra_column_references(self):
        rows=[(c,True,c in INSERT,c in UPDATE,False) for c in READ]+[('future_column',True,False,False,True)]
        self.assertEqual(inspect_grants(Conn(columns=rows))['result'],'HOLD')
    def test_missing_table_or_column(self):
        with self.assertRaisesRegex(RuntimeError,'DIALOGUE_TABLE_MISSING'): inspect_grants(Conn(table=None))
        with self.assertRaisesRegex(RuntimeError,'DIALOGUE_COLUMN_CONTRACT'): inspect_grants(Conn(columns=[]))

if __name__=='__main__': unittest.main()
