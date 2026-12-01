import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MANAGED_FILES, type ManagedFile } from "./constants.ts";

/** SHA-256 of the exact file bytes (no normalisation: any formatting change is drift by design). */
export const sha256 = (data: Uint8Array | string): string => createHash("sha256").update(data).digest("hex");

export function fileHashes(dir: string): Record<ManagedFile, string> {
  const out = {} as Record<ManagedFile, string>;
  for (const f of MANAGED_FILES) out[f] = sha256(readFileSync(join(dir, f)));
  return out;
}
