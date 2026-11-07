# Isolated interactive preview — actual status

Checked: 2026-11-04, after verified source `a453ac86` was pushed to canonical PR #704.
Uses the exact existing React VetoChartsExperience, not a screenshot/HTML clone.
Local React review is interactive and its tests/builds pass. No public URL is claimed.

The user already confirmed **My Workspace**, ID `tea-dbjdk5k9v7es739q3scg`.
Read-only inventory before/after retry: **14 existing services**; none named
`veto-charts-v10-review`. No existing service was changed.

The actual new Static Site creation request used:

| Field | Value |
| --- | --- |
| Name | veto-charts-v10-review |
| Repo | https://github.com/margaryanlabs/decision-command |
| Branch | feat/veto-charts-v10-hybrid-20261103 |
| Build | npm ci --no-audit --no-fund && npm run build:charts-render |
| Publish | dist/charts-review |
| AutoDeploy | no |

Render returned **HTTP 400 / INVALID_ARGUMENT**:

> passed in repository URL is invalid or unfetchable: https://github.com/margaryanlabs/decision-command

This occurred **before provisioning/build**. It is not a Vite/Nitro build failure,
not an automatic-approval rejection, and not a successful deploy. The exact Git
credential/app-scope cause is not exposed by this error.

Owner action: configure [Render's GitHub App repository access](https://github.com/apps/render/installations/new)
for the relevant account/organization to include **margaryanlabs/decision-command**,
save it, and verify the connected GitHub identity in Render. Include the selected
repository rather than broadening all-repository access unnecessarily.
[Render Git-provider instructions](https://render.com/docs/git-provider#github-details).

Then retry creation of this **new** Static Site with the settings above, monitor
the actual deploy ID/build logs until live, and open `/` and `/veto-charts/` to
verify real market requests, interaction, viewport, Replay and mobile geometry.
Do not reuse the existing screenshot services sourced from Telegram-story-bot.
Do not change production or main.

The review header remains REVIEW/PREVIEW · NO TRADING, with no fake auth, API key,
connected LLM or order execution. Public `noindex` is not access control.
