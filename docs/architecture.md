# Architecture and ownership

```
Enigma static Next.js export ── Firebase Hosting (engima-60fb0)          owned by stokastisk-ai/enigma   (firebase.json "hosting")
        │
Firebase Auth + Cloud Firestore (default, nam5) + Security Rules          rules + indexes owned HERE
        │  outbound HTTPS only (Identity Toolkit + Firestore REST, runtime identity, rules enforced)
Kaggle notebook ── enigma_connector ── Stokastisk build 5 / vLLM on 127.0.0.1 ── 2× Tesla T4   connector: enigma; notebooks: stokastisk
```

| Responsibility | Repository | Path |
|---|---|---|
| Firestore Security Rules, composite indexes, field overrides | **stokastisk-ai/firebase** | `firestore.rules`, `firestore.indexes.json` |
| Rules / index deployment (`firestore:rules`, `firestore:indexes`) | **stokastisk-ai/firebase** | `scripts/deploy-indexes.ts` (`npm run deploy:indexes`) |
| Copies used by Enigma's emulator tests and local development | stokastisk-ai/enigma | `firebase/` (+ `config-lock.json`), byte-identical |
| Query → index catalogue and audit (queries live in Enigma) | stokastisk-ai/enigma | `scripts/audit_firestore_indexes.py` |
| Hosting deploy (static export, security headers, cache policy) | stokastisk-ai/enigma | `firebase.json` `hosting` |
| Python connector (Firestore REST) | stokastisk-ai/enigma | `connector/enigma_connector/` |
| Kaggle notebooks (generated in Enigma, published in Stokastisk) | stokastisk-ai/stokastisk | `notebooks/` |
| Stokastisk SDK wheel (build 5, immutable) | stokastisk-ai/stokastisk | release assets |

## Drift control
* Change rules or indexes **here**, then `npm run sync:write` (copies both files and `config-lock.json` into an Enigma checkout) and open
  PRs in both repositories.
* CI here (`validate.yml`) checks the lock, validates the config, runs the rules tests under the emulator, checks out Enigma at the ref in
  `.github/enigma-ref` (an immutable Enigma commit) and fails on drift, and runs Enigma's query → index audit against this manifest.
  Move that pin forward only through a reviewed change, and only to a CI-passing commit on Enigma `main` whose `firebase/` copies match this
  repository (currently the merge of stokastisk-ai/enigma#11, `a8914a7`). The pin points one way only: Enigma pins file hashes
  (`firebase/config-lock.json`), not a commit of this repository, so there is no circular dependency.
* CI in Enigma checks its copies against its `firebase/config-lock.json`, so neither side can change silently.
