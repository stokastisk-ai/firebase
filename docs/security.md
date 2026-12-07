# Security

* **Security Rules are the authorisation layer.** The browser and the Kaggle connector talk to Firestore directly; every read and write is
  checked by `firestore.rules`. Workspace membership/roles gate human access; `runtimeIdentities/{uid}` binds a runtime identity to exactly one
  workspace, project and runtime.
* **Kaggle never holds an admin credential.** The only Kaggle Secret is `ENIGMA_RUNTIME_TOKEN` (`efb1.…`): it signs in a dedicated, revocable
  Firebase Auth user whose rules allow only its own runtime, runs, telemetry, jobs and diagnostics. No service account or Admin SDK key is used.
* **The Firebase web config (apiKey, appId, projectId) is public client metadata**, not a secret; access is controlled by rules and Auth.
  Private keys (service accounts, OAuth client secrets, refresh tokens, runtime keys) never belong in this repository: `.gitignore` is an
  allowlist and CI scans for credential patterns.
* Production state is read with the owner's Firebase CLI login on the owner's workstation only (read-only tooling; tokens are never printed).
* The repository is **public**. CI runs on `pull_request` only (never `pull_request_target`), with `contents: read`, no secrets and
  `persist-credentials: false`; it scans tracked files and the full history. Production commands exist only as owner-run scripts.
* Tooling never builds shell command lines: every child process is spawned with `shell: false` and a fixed argument vector
  (`scripts/lib/exec.ts`). Production inspection issues HTTP GET only, to `engima-60fb0/(default)` only.

## Limits of the production setup

* Telemetry, diagnostic, audit and conversation writes are not rate-limited by rules, and the Spark daily quota is shared by the whole project.
* `disable-user` also revokes the runtime identities that person issued; `enable-user` does not restore them.
* Prompts and replies are stored in Firestore, are not end-to-end encrypted and are not deleted automatically (`prune` is run by the owner).
* A runtime identity's reports (software identity, topology, results) are self-reported, not attested.
* Source review and CI emulator results do not prove what is deployed now; `npm run verify:production` (owner) is the check for that.
