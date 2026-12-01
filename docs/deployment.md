# Deployment

Target: **`engima-60fb0`** only (`.firebaserc` allows no other alias; `npm run validate` rejects a different spelling). Spark plan: no
Functions, Cloud Run, Storage or billing.

## Indexes (additive)
1. Edit `firestore.indexes.json`; `npm run sync:write`; add the query shape to Enigma's `scripts/audit_firestore_indexes.py` if new.
2. `npm run validate && npm test`.
3. `ENIGMA_DIR=../Project-Enigma scripts/deploy-indexes.sh`. This never passes `--force`: the CLI keeps production indexes that are missing from
   the manifest and lists them; reconcile them into the manifest instead of deleting them.
4. `scripts/verify-production.sh` until every required index is **READY**. A successful deploy command only means the build was submitted.

## Rules
Deploy rules only for a confirmed rules change, after the emulator tests pass:
`npx firebase deploy --only firestore:rules --project engima-60fb0`. Never weaken a rule to make a test or a dashboard pass.

## Hosting
Not from here: Enigma builds the static export and deploys `hosting` from its own repository.

## Log
| Date (UTC) | What | Result |
|---|---|---|
| 2026-12-01 | index `telemetry (projectId ASC, lastAt DESC)` (additive) | deployed; READY verified by `--live` audit and a production DESC query |
