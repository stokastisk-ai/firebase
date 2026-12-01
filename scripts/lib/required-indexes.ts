/**
 * Composite indexes that must never disappear from the manifest (all are deployed and READY in engima-60fb0). The query that needs each one
 * lives in stokastisk-ai/enigma and is catalogued by its scripts/audit_firestore_indexes.py (`npm run audit:queries`). Removing an entry here
 * is a deliberate, reviewed change; a language migration or refactor must not drop one silently.
 */
import type { CompositeIndex, Order } from "./schema.ts";

const ix = (collectionGroup: string, ...fields: Array<[string, Order]>): CompositeIndex =>
  ({ collectionGroup, queryScope: "COLLECTION", fields: fields.map(([fieldPath, order]) => ({ fieldPath, order })) });

export const REQUIRED_INDEXES: readonly { readonly index: CompositeIndex; readonly usedBy: string }[] = [
  { index: ix("jobs", ["runtimeId", "ASCENDING"], ["status", "ASCENDING"], ["createdAt", "ASCENDING"]), usedBy: "connector job claim (pending, oldest first)" },
  { index: ix("jobs", ["runtimeId", "ASCENDING"], ["status", "ASCENDING"], ["leaseExpiresAt", "ASCENDING"]), usedBy: "connector expired-lease reclaim" },
  { index: ix("telemetry", ["projectId", "ASCENDING"], ["lastAt", "ASCENDING"]), usedBy: "telemetry by project, ascending (kept: deployed and READY)" },
  { index: ix("telemetry", ["projectId", "ASCENDING"], ["lastAt", "DESCENDING"]), usedBy: "dashboard telemetry window: limitToLast() runs lastAt DESC (2026-11-30 incident)" },
  { index: ix("telemetry", ["runId", "ASCENDING"], ["firstAt", "ASCENDING"]), usedBy: "run detail telemetry" },
  { index: ix("conversations", ["projectId", "ASCENDING"], ["updatedAt", "DESCENDING"]), usedBy: "Playground conversation list" },
  { index: ix("runs", ["projectId", "ASCENDING"], ["startedAt", "DESCENDING"]), usedBy: "Runs & benchmarks list" },
  { index: ix("runs", ["runtimeId", "ASCENDING"], ["status", "ASCENDING"]), usedBy: "connector: abort left-over active runs" },
  { index: ix("runtimeIdentities", ["workspaceId", "ASCENDING"], ["runtimeId", "ASCENDING"]), usedBy: "runtime credential listing / revocation" },
];
