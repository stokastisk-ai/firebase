#!/usr/bin/env bash
# Compatibility wrapper (documented in Enigma and earlier docs). The logic is TypeScript: scripts/deploy-indexes.ts.
# Without --yes this only prints the plan. Never deploys rules, never passes --force.
set -euo pipefail
cd "$(dirname "$0")/.."
exec npx --no-install tsx scripts/deploy-indexes.ts "$@"
