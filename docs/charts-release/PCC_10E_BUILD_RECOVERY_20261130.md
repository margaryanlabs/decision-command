# PCC-10E — first integrated build recovery

Exact integrated candidate e4f50bfc2d16c96f12cc6807d1c7e899f287273c, Vercel deployment dpl_6A5icrZDFcrgGxXuD7QZHeHUQWcc: ERROR, build:charts-render exited 1 after typecheck:charts and test:pcc. Native test:pcc: 26/27 passed, 1 failed, 0 skipped. Stack tests/veto-pcc-financial-brief.test.mjs:14:9. Previous test required AbortSignal.timeout(12000), intentionally replaced by PCC-10D compatible AbortController helper. Updated assertion requires the existing bounded helper, transport cancellation, JSON body read within the same deadline and absence of unsupported APIs. Dedicated seven native helper tests passed in hosted run. No runtime code changed, no test removed or disabled. Repeat complete build required; legacy staging and browser gates have not run on this candidate. No production, credentials, billing or resource changes.

Build: https://vercel.com/labsmargaryan-5386/veto-charts-v28-isolated-qa/6A5icrZDFcrgGxXuD7QZHeHUQWcc
