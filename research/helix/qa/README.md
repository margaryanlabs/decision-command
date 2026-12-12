# HELIX Q049E — isolated native reproduction

Source: 5a8bd7786af857a0ef29fd59c95ee47c06993ae6. External SENTINEL: 91184bf63fe7cd5630cd1e16cc79c1ed2dd3f359.
All 25 manifest pins checked against source Git trees; exact SENTINEL blob independently checked. Original native runner and archive tree pinned.
Run `bash research/helix/qa/run-q049e-pinned.sh` from a trusted checkout containing both source commits. No implicit fetch, npm install, network/provider call, DB connection, or production deploy. The script exports a temporary offline fixture and strips inherited environment before Node. A shell wrapper is not a network sandbox; use an isolated trusted environment. If commits are absent, obtain the exact authorized commits separately. Do not substitute current runtime dependencies.
This wrapper is prepared, not executed. Full native acceptance, independent current runtime compatibility, source-data rights, durable journal and worker acceptance remain HOLD. No candidate lock, paper/live permission, or performance claim.
