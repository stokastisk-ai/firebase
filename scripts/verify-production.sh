#!/usr/bin/env bash
# Compatibility wrapper. Read-only production check, implemented in scripts/verify-production.ts (owner login; never prints a token).
set -euo pipefail
cd "$(dirname "$0")/.."
exec npx --no-install tsx scripts/verify-production.ts "$@"
