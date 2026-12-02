# stokastisk-ai/firebase

Authoritative Firestore configuration for **Enigma** on Firebase project **`engima-60fb0`** (spelled `engima`), database `(default)`, Spark plan.

| Path | Purpose |
|---|---|
| `firestore.rules` | Security Rules: the only authorisation layer (no server exists on Spark) |
| `firestore.indexes.json` | Composite indexes and field overrides |
| `config-lock.json` | SHA-256 of both files; Enigma carries an identical lock |
| `firebase.json`, `.firebaserc` | Firestore-only Firebase CLI configuration, pinned to `engima-60fb0` |
| `scripts/*.ts` | Strict TypeScript tooling: validate, secret scan, drift check / sync, query audit, read-only production verification, additive index deploy |
| `scripts/lib/` | Typed models, runtime JSON validation, shell-free process execution |
| `tests/rules/` | Security Rules tests (Firestore emulator, `demo-` project) |
| `tests/deployment/` | Tooling tests (config parsing, drift, secrets, deploy safeguards, read-only verification, process handling) |

Firebase-native files (`firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `config-lock.json`) stay in the formats the
Firebase CLI requires. The tooling is TypeScript run with [`tsx`](https://tsx.is) (pinned); `npm run build` also compiles it with `tsc`.

## Commands (Node.js >= 24.12.0, required by the Firebase SDK 13.3.0 and rules-unit-testing 6.0.0; CI tests 24.12.0 and 24)

```bash
npm ci                          # reproducible install from package-lock.json
npm run typecheck               # tsc, strict (noUncheckedIndexedAccess, exactOptionalPropertyTypes, ...)
npm run lint                    # ESLint + typescript-eslint strict-type-checked
npm run build                   # compile to dist/ (git-ignored)
npm run validate                # project alias, database, manifest shape, required indexes, rules sanity, lock hashes
npm run scan:secrets            # tracked files   (also :staged and :history); prints file:line:pattern, never a value
npm run sync:check              # drift against an Enigma checkout (--enigma DIR, $ENIGMA_DIR, or ../Project-Enigma)
npm run sync:write              # explicit: refresh config-lock.json and copy rules, indexes and lock into Enigma
npm run audit:queries           # every Enigma query shape has its composite index in this manifest (static)
npm run test:unit               # tooling tests, no emulator
npm run test:rules              # rules + tooling tests (expects a running emulator)
npm test                        # the same under `firebase emulators:exec` (project demo-enigma)
npm run verify:production       # READ-ONLY: every manifest index deployed and READY (owner login)
npm run deploy:indexes          # prints the additive plan; add `-- --yes` to deploy (never --force)
```

`scripts/deploy-indexes.sh` and `scripts/verify-production.sh` remain as thin wrappers for existing documentation.

Ownership is split by repository: see [docs/architecture.md](docs/architecture.md). Deployment, security and troubleshooting notes are in `docs/`.
