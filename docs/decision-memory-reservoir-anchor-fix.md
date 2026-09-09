# Decision Memory reservoir anchor fix

Production `public.veto_live_decision_history.model_version` may be null. Reservoir history rows are therefore treated only as timestamp anchors; authoritative model/schema/regime metadata is loaded from the exact immutable `trade_admission` observation resolved by symbol, direction, and source timestamp.

The selector bounds history per calendar day before joining `veto.signal_observations`, preserving indexed access and preventing the wide history join from timing out.
