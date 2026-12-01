"""ADV-010B: predeclared event-window controls, descriptive only."""
from dataclasses import asdict, dataclass
from math import isfinite
from . import causal_diagnostics as cd, cross_market as cm
from .hypothesis_book import digest, identity, stamp

VERSION = 'causal-falsification-v1'
H = 24 * cm.STEP


@dataclass(frozen=True, slots=True)
class Design:
    event_id: str
    event_ms: int
    treated: str
    comparison: str
    tolerance_pp: float
    declared_committed_ms: int


def review(design, design_hash, left, right, cutoff, objects, *, verify=None):
    """Trusted server design receipt and indexed rows only, not a causal estimator.

    The declared commitment and hash do not prove actual preregistration.
    No result until all fixed 24-hour windows have completed.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'windows': [],
            'verdict': 'NOT_CAUSALLY_IDENTIFIED', 'conclusion_allowed': False,
            'prospective_commitment_verified_here': False,
            'decision': 'WAIT', 'grants_execution_authority': False}
    try:
        if (not isinstance(design, Design) or not identity(design.event_id)
                or not stamp(design.event_ms) or design.event_ms % cm.STEP
                or not stamp(design.declared_committed_ms) or design.declared_committed_ms > design.event_ms-2*H
                or design.treated not in cm.SYMBOLS or design.comparison not in cm.SYMBOLS
                or design.treated == design.comparison or type(design.tolerance_pp) not in (int, float)
                or not isfinite(design.tolerance_pp) or not 0 < design.tolerance_pp <= 20
                or not identity(design_hash) or digest(asdict(design)) != design_hash or not stamp(cutoff)):
            return base
        end = design.event_ms + H
        if cutoff < end:
            return {**base, 'state': 'PENDING_WINDOW'}
        if verify is None:
            from .contextual_agent import verify_observation as verify
        captured = {}
        def capture(row, symbol, at, store, *, include_closes):
            result = verify(row, symbol, at, store, include_closes=include_closes)
            captured[symbol] = result['closes']
            return result
        checked = cd.review(left, right, design.treated, design.comparison, end, cutoff, objects, verify=capture)
        if checked['state'] != 'DESCRIPTIVE_ASSOCIATION_ONLY':
            return base
        a, b = captured[design.treated], captured[design.comparison]
        windows = []
        for label, stop in (('EARLIER_CONTROL', design.event_ms-H), ('PRE_EVENT', design.event_ms), ('POST_EVENT', end)):
            m = cm.metrics(a, b, stop, 24)
            windows.append({'window': label, 'start_ms': m['start_ms'], 'end_ms': m['end_ms'],
                            'treated_return_pct': m['left_return_pct'], 'comparison_return_pct': m['right_return_pct'],
                            'relative_return_pp': m['relative_return_pp']})
        earlier, pre, post = (w['relative_return_pp'] for w in windows)
        placebo = pre-earlier
        contrast = post-pre
        if not all(isfinite(v) for v in (placebo, contrast)):
            return base
        flags = []
        if abs(pre) > design.tolerance_pp: flags.append('PRE_EVENT_RELATIVE_MOVE')
        if abs(placebo) > design.tolerance_pp: flags.append('PLACEBO_CONTRAST')
        return {**base, 'state': 'CONTROL_WARNING' if flags else 'NO_CHECKED_CONTROL_WARNING',
                'windows': windows, 'design_hash': design_hash, 'event_id': design.event_id,
                'declared_committed_ms': design.declared_committed_ms, 'as_of_ms': cutoff,
                'evidence': checked['evidence'], 'pre_event_warning_tolerance_pp': design.tolerance_pp,
                'placebo_contrast_pp': placebo, 'post_minus_pre_relative_return_pp': contrast,
                'warning_codes': flags, 'limitations': [
                    'Unverified event clock and comparator suitability; no exogenous shock or independent control established.',
                    'A tolerance is a research rule, not a p-value or significance test.',
                    'No warning does not establish causality, parallel trends or predictive skill.',
                    'Retrospective archive snapshot; original availability of all historical bars is not established.']}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, OSError, RecursionError):
        return base
