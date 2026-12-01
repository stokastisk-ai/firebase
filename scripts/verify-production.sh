#!/usr/bin/env bash
# Read-only production check (owner workstation; uses the Firebase CLI login, never prints a token): every index the Enigma queries need is
# deployed AND READY. ENIGMA_DIR must point at an Enigma checkout (the query catalogue lives next to the queries).
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ENIGMA_DIR:?set ENIGMA_DIR to an Enigma checkout}"
FIREBASE_CLI="${FIREBASE_CLI:-firebase}" python3 "$ENIGMA_DIR/scripts/audit_firestore_indexes.py" --live --manifest firestore.indexes.json --project engima-60fb0
