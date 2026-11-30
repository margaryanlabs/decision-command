# PCC-02 — identity/session mutation safety

Found stale closures in saveName and modifyWatch that could restore old member state after sign-out/account switch, despite DB RLS. Added pre/post verified owner and generation checks, functional member updates, reset of owner-specific form state on auth transition, and Telegram watch completion token comparison. Existing profile loader now verifies the owner before upsert. No changes to Auth settings, data, RLS, billing or execution.

PCC-01 PR #967 was draft, mergeable, not merged; its Actions run concluded startup_failure. This is not a passing native test. New source assertions checked in preparation; native Node suite and real browser/OTP A/B remain pending. No new infrastructure or deployment.
