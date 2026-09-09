from __future__ import annotations

from dataclasses import dataclass


ORDER={"NO_DATA":0,"VETO":1,"WAIT":2,"OBSERVE":3,"READY":4}


@dataclass(slots=True)
class MarketDecisionState:
    state:str="NO_DATA"
    candidate:str="NO_DATA"
    confirmations:int=0

    def update(self, *, data_status:str, safety_verdict:str, confidence:float, tactical_action:str)->str:
        target=derive_target_state(data_status=data_status,safety_verdict=safety_verdict,confidence=confidence,tactical_action=tactical_action)

        # NO_DATA means required market evidence is actually unavailable or invalid.
        # Once a scorer has a valid snapshot, keeping NO_DATA for generic improvement
        # hysteresis is semantically wrong and creates a false empty state after every
        # process restart. Leave NO_DATA immediately, but do not jump straight from a
        # cold start to READY: a clean/strong first observation begins at OBSERVE and
        # still needs the normal persistence confirmations before full readiness.
        if self.state == "NO_DATA" and data_status != "INVALID":
            if target == "READY":
                self.state="OBSERVE"; self.candidate="READY"; self.confirmations=1
            else:
                self.state=target; self.candidate=target; self.confirmations=0
            return self.state

        # Deterioration is immediate. Improvement needs persistence to avoid flicker.
        if ORDER[target] < ORDER[self.state]:
            self.state=target; self.candidate=target; self.confirmations=0; return self.state
        if target == self.state:
            self.candidate=target; self.confirmations=0; return self.state
        if target != self.candidate:
            self.candidate=target; self.confirmations=1
        else:
            self.confirmations += 1
        required=3 if target in {"OBSERVE","READY"} else 2
        if self.confirmations>=required:
            self.state=target; self.confirmations=0
        return self.state


def derive_target_state(*,data_status:str,safety_verdict:str,confidence:float,tactical_action:str)->str:
    if data_status=="INVALID": return "NO_DATA"
    if safety_verdict=="VETO" or tactical_action=="SKIP": return "VETO"
    if data_status=="DEGRADED" or safety_verdict=="HIGH_RISK" or tactical_action in {"WAIT_OR_REDUCE","REDUCE_SIZE","DO_NOT_CHASE"}: return "WAIT"
    if safety_verdict=="CAUTION" or confidence<.60 or tactical_action in {"WATCH","LIMIT_PREFERRED"}: return "OBSERVE"
    if safety_verdict=="CLEAN" and confidence>=.60 and tactical_action in {"SETUP_OBSERVABLE","EXECUTION_ACCEPTABLE"}: return "READY"
    return "OBSERVE"
