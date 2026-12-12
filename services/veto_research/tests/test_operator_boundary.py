"""ASGI boundary test of the actual operator AST; no DB or provider."""
import ast
from hmac import compare_digest
import os
from pathlib import Path
from typing import Annotated
import unittest
from unittest.mock import patch
from uuid import UUID

from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.testclient import TestClient


class OperatorBoundaryTests(unittest.TestCase):
    def test_unique_canonical_actor_and_gateway_credentials(self):
        source = Path(__file__).resolve().parents[1] / "veto_research" / "api.py"
        tree = ast.parse(source.read_text(encoding="utf-8"))
        node, = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "operator"]
        scope = dict(globals())
        exec(compile(ast.Module(body=[node], type_ignores=[]), str(source), "exec"), scope)
        operator = scope["operator"]
        app = FastAPI()
        calls = []

        @app.get("/probe")
        def probe(actor: Annotated[UUID, Depends(operator)]):
            calls.append(actor)
            return {"actor": str(actor)}

        client = TestClient(app)
        token = "x" * 48
        actor = "abcdef12-1111-4111-8111-111111111111"
        a = ("Authorization", "Bearer " + token)
        b = ("X-Veto-Actor", actor)
        cases = [
            ([a, b], 200), ([a, ("X-Veto-Actor", actor.upper())], 200),
            ([], 404), ([a], 404), ([b], 404), ([a, a, b], 404),
            ([a, b, b], 404),
            ([a, b, ("X-Veto-Actor", "22222222-2222-4222-8222-222222222222")], 404),
            ([a, ("X-Veto-Actor", "00000000-0000-0000-0000-000000000000")], 404),
            ([a, ("X-Veto-Actor", actor.replace("-", ""))], 404),
            ([a, ("X-Veto-Actor", "bad")], 404),
            ([("Authorization", "Bearer wrong"), b], 404),
        ]
        with patch.dict(os.environ, {"VETO_RESEARCH_GATEWAY_TOKEN": token}):
            for headers, expected in cases:
                with self.subTest(headers=headers):
                    before = len(calls)
                    response = client.get("/probe", headers=headers)
                    self.assertEqual(response.status_code, expected)
                    self.assertEqual(len(calls) - before, int(expected == 200))
        with patch.dict(os.environ, {"VETO_RESEARCH_GATEWAY_TOKEN": "short"}):
            self.assertEqual(client.get("/probe", headers=[a, b]).status_code, 404)
