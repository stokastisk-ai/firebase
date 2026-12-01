/** Fixed production identity. Spelled exactly: "engima", not "enigma". */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isRecord } from "./json.ts";

export const PROJECT = "engima-60fb0";
export const DATABASE = "(default)";
/** Files Enigma keeps byte-identical copies of under firebase/, pinned by config-lock.json. */
export const MANAGED_FILES = ["firestore.rules", "firestore.indexes.json"] as const;
export type ManagedFile = (typeof MANAGED_FILES)[number];
export const LOCK_SOURCE = "stokastisk-ai/firebase";

/** Repository root: the nearest ancestor holding this repository's package.json (works for tsx sources and the compiled dist/). */
function findRoot(start: string): string {
  for (let d = start; ; d = dirname(d)) {
    try {
      const pkg: unknown = JSON.parse(readFileSync(join(d, "package.json"), "utf8"));
      if (isRecord(pkg) && pkg.name === PACKAGE_NAME) return d;
    } catch { /* not here */ }
    if (dirname(d) === d) throw new Error(`cannot locate the ${PACKAGE_NAME} repository root from ${start}`);
  }
}
export const PACKAGE_NAME = "stokastisk-ai-firebase";
export const ROOT = findRoot(dirname(fileURLToPath(import.meta.url)));
