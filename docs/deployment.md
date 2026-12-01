# Deployment

Target: **`engima-60fb0`** only (`.firebaserc` allows no other alias; `npm run validate` rejects a different spelling). Spark plan: no
Functions, Cloud Run, Storage or billing.

## Indexes (additive)
1. Edit `firestore.indexes.json`; `npm run sync:write`; add the query shape to Enigma's `scripts/audit_firestore_indexes.py` if new.
2. `npm run validate && npm run audit:queries && npm test`.
3. `npm run deploy:indexes` prints the plan (indexes to create, production-only indexes) after checking that the target is `engima-60fb0` /
   `(default)`. It **refuses** while production holds an index the manifest lacks: reconcile it into the manifest, never delete it.
   `npm run deploy:indexes -- --yes` then runs `firebase deploy --only firestore:indexes --project engima-60fb0 --non-interactive`
   (the argument vector is fixed and checked; `--force` is rejected).
4. `npm run verify:production` until every index is **READY**. A successful deploy command only means the build was submitted, and emulator
   tests say nothing about production index readiness.

## Rules
Deploy rules only for a confirmed rules change, after the emulator tests pass:
`npx firebase deploy --only firestore:rules --project engima-60fb0`. Never weaken a rule to make a test or a dashboard pass.

## Hosting
Not from here: Enigma builds the static export and deploys `hosting` from its own repository.

## Log
| Date (UTC) | What | Result |
|---|---|---|
| 2026-12-01 | index `telemetry (projectId ASC, lastAt DESC)` (additive) | deployed; READY verified by `--live` audit and a production DESC query |
| 2026-12-01 | TypeScript tooling migration | no production change; `verify:production` read 9/9 READY |
