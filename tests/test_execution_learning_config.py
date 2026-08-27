import os
from unittest.mock import patch

from services.veto_intelligence.veto_intelligence.config import load_config


def test_execution_learning_disabled_by_default():
    with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_EXECUTION_LEARNING_ENABLED":""},clear=False):
        cfg=load_config()
        assert cfg.execution_learning_enabled is False


def test_execution_learning_requires_explicit_enable():
    with patch.dict(os.environ,{"VETO_DB_URL":"postgresql://localhost/db","VETO_EXECUTION_LEARNING_ENABLED":"true"},clear=False):
        cfg=load_config()
        assert cfg.execution_learning_enabled is True
