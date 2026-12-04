"""Cooperative in-process lifecycle for the bounded native research plan."""


class ResearchCancelled(RuntimeError):
    """The caller cancelled at a safe boundary; no final report is emitted."""


def checkpoint(phase, attempted, total, *, on_progress=None, should_cancel=None):
    """Report attempts, not evidence coverage; callbacks are trusted server hooks."""
    if (phase not in ("READING", "RECONCILING", "REPORT_READY")
            or type(attempted) is not int or type(total) is not int
            or not 1 <= total <= 4 or not 0 <= attempted <= total
            or (phase != "READING" and attempted != total)):
        raise ValueError("INVALID_RESEARCH_PROGRESS")
    if should_cancel is not None and should_cancel():
        raise ResearchCancelled("RESEARCH_CANCELLED")
    if on_progress is not None:
        on_progress({"phase": phase, "attempted_sections": attempted,
                     "total_sections": total, "coverage_finalized": phase == "REPORT_READY"})
    if phase != "REPORT_READY" and should_cancel is not None and should_cancel():
        raise ResearchCancelled("RESEARCH_CANCELLED")
