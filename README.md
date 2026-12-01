# stokastisk-ai/firebase

Authoritative Firestore configuration for **Enigma** on Firebase project **`engima-60fb0`** (spelled `engima`), database `(default)`, Spark plan.

| File | Purpose |
|---|---|
| `firestore.rules` | Security Rules: the only authorisation layer (no server exists on Spark) |
| `firestore.indexes.json` | Composite indexes and field overrides |
| `config-lock.json` | SHA-256 of both files; Enigma carries an identical lock |
| `scripts/` | validate, drift check / sync, additive index deploy, read-only production verification |
| `tests/rules/` | Security Rules tests (Firestore emulator, `demo-` project) |
| `tests/deployment/` | configuration invariants |

```bash
npm ci
npm run validate                         # project alias, database, manifest shape, lock hashes
npm run sync:check                       # drift against an Enigma checkout ($ENIGMA_DIR or ../Project-Enigma)
npm test                                 # rules + config tests under the emulator (project demo-enigma)
ENIGMA_DIR=../Project-Enigma scripts/deploy-indexes.sh     # additive, never --force
ENIGMA_DIR=../Project-Enigma scripts/verify-production.sh  # every required index READY (owner login, read-only)
```

Ownership is split by repository: see [docs/architecture.md](docs/architecture.md). Deployment, security and troubleshooting notes are in `docs/`.
