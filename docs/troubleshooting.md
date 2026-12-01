# Troubleshooting

### Dashboard: "Firestore query unavailable. A required database index is missing or still building."
A query shape has no READY composite index. Run `npm run verify:production` (and `npm run audit:queries`). Remember that `limitToLast()` is executed with
every order direction reversed: `orderBy("lastAt")` + `limitToLast` needs `lastAt DESCENDING` (the 2026-11-30 incident on /app, /app/gpus,
/app/inference). Indexes take minutes to build after a deploy.

### Runtime shows "Never connected" although the Kaggle connector registered
Runtime **names are not unique**. Compare the runtime **id** printed by notebook 03 (03-1 / 03-7) with the id shown on the Runtimes page
(first 8 characters next to every name) and the selected **project**. On 2026-11-30 the connector was online in project *Default* while
the console showed a new project with a new, never-connected runtime of the same name; the console now shows a "runtime is connected in
another project" banner with a switch button.

### Connector: `claim_missing_index`
The job-claim query needs `jobs (runtimeId, status, createdAt)` / `(runtimeId, status, leaseExpiresAt)`. Notebook 03-1 checks this before
starting the GPU and reports `PRODUCTION_INDEX_NOT_READY`.
