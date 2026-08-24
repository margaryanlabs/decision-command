from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Iterable


class ShockDirective(StrEnum):
    HOLD = "HOLD"
    REDUCE = "REDUCE"
    EXIT = "EXIT"


@dataclass(frozen=True)
class PositionThesisLink:
    position_id: str
    asset: str
    thesis_tags: frozenset[str]
    critical_tags: frozenset[str] = frozenset()


@dataclass(frozen=True)
class ThesisShock:
    tag: str
    severity: float
    invalidated: bool = False


@dataclass(frozen=True)
class ShockImpact:
    position_id: str
    asset: str
    directive: ShockDirective
    matched_tags: tuple[str, ...]
    reason_codes: tuple[str, ...]


def propagate_thesis_shocks(
    links: Iterable[PositionThesisLink],
    shocks: Iterable[ThesisShock],
    *,
    reduce_threshold: float = 0.45,
    exit_threshold: float = 0.80,
) -> tuple[ShockImpact, ...]:
    if not (0 < reduce_threshold < exit_threshold <= 1):
        raise ValueError("invalid shock thresholds")
    shock_map: dict[str, ThesisShock] = {}
    for shock in shocks:
        if shock.tag in shock_map:
            raise ValueError("duplicate thesis shock tag")
        if not 0 <= shock.severity <= 1:
            raise ValueError("shock severity must be within 0..1")
        shock_map[shock.tag] = shock

    impacts: list[ShockImpact] = []
    seen_positions: set[str] = set()
    for link in links:
        if link.position_id in seen_positions:
            raise ValueError("duplicate position_id")
        seen_positions.add(link.position_id)
        matched = tuple(sorted(tag for tag in link.thesis_tags if tag in shock_map))
        if not matched:
            impacts.append(ShockImpact(link.position_id, link.asset, ShockDirective.HOLD, (), ()))
            continue

        critical_invalidated = any(
            tag in link.critical_tags and shock_map[tag].invalidated for tag in matched
        )
        worst = max(shock_map[tag].severity for tag in matched)
        if critical_invalidated or worst >= exit_threshold:
            impacts.append(
                ShockImpact(
                    link.position_id,
                    link.asset,
                    ShockDirective.EXIT,
                    matched,
                    ("CRITICAL_THESIS_SHOCK" if critical_invalidated else "SEVERE_THESIS_SHOCK",),
                )
            )
        elif worst >= reduce_threshold:
            impacts.append(
                ShockImpact(link.position_id, link.asset, ShockDirective.REDUCE, matched, ("THESIS_SHOCK_REDUCE",))
            )
        else:
            impacts.append(ShockImpact(link.position_id, link.asset, ShockDirective.HOLD, matched, ("THESIS_SHOCK_MONITOR",)))
    return tuple(impacts)
