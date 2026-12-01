#!/usr/bin/env bash
# Additive index deployment to engima-60fb0 ONLY. Never passes --force, so indexes that exist in production but not in the manifest are
# reported by the CLI and kept, never deleted. Rules are NOT deployed here (deploy-rules is a separate, deliberate step).
set -euo pipefail
cd "$(dirname "$0")/.."
FIREBASE="${FIREBASE_CLI:-npx --no-install firebase}"
node scripts/validate-config.mjs
if [ -n "${ENIGMA_DIR:-}" ]; then python3 "$ENIGMA_DIR/scripts/audit_firestore_indexes.py" --manifest firestore.indexes.json; fi
$FIREBASE deploy --only firestore:indexes --project engima-60fb0 --non-interactive
echo "submitted. Index builds are asynchronous: run scripts/verify-production.sh until every index is READY."
