"""VETO Decision Intelligence worker.

The package deliberately keeps deterministic market calculations separate from
LLM explanation. Public symbols exported here are stable integration points;
provider payloads and database rows must be normalized before entering them.
"""

__version__ = "0.3.37"
