// Shared helpers for the config scripts (Node >= 20, no dependencies).
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PROJECT = "engima-60fb0";            // spelled exactly: "engima", not "enigma"
export const DATABASE = "(default)";
export const MANAGED = ["firestore.rules", "firestore.indexes.json"];   // files Enigma keeps byte-identical copies of under firebase/
export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
export const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
export const fileHashes = (dir) => Object.fromEntries(MANAGED.map((f) => [f, sha256(readFileSync(join(dir, f)))]));

/** Every problem with this repository's configuration; empty = valid. */
export function validate(root = ROOT) {
  const p = [];
  const fb = readJson(join(root, "firebase.json"));
  if (Object.keys(fb).some((k) => !["firestore", "emulators"].includes(k))) p.push("firebase.json may only configure firestore (+ emulators): hosting is deployed from the Enigma repository");
  if (fb.firestore?.database !== DATABASE) p.push(`firebase.json firestore.database must be ${DATABASE}`);
  if (fb.firestore?.rules !== "firestore.rules" || fb.firestore?.indexes !== "firestore.indexes.json") p.push("firebase.json must point at firestore.rules and firestore.indexes.json");
  const rc = readJson(join(root, ".firebaserc"));
  if (rc.projects?.default !== PROJECT || Object.keys(rc.projects ?? {}).length !== 1) p.push(`.firebaserc must have exactly one project alias, default = ${PROJECT}`);
  const ix = readJson(join(root, "firestore.indexes.json"));
  const seen = new Set();
  for (const i of ix.indexes ?? []) {
    if (!i.collectionGroup || !["COLLECTION", "COLLECTION_GROUP"].includes(i.queryScope) || !Array.isArray(i.fields) || i.fields.length < 2) p.push(`malformed index ${JSON.stringify(i)}`);
    for (const f of i.fields ?? []) if (!f.fieldPath || (!f.order && !f.arrayConfig)) p.push(`malformed index field in ${i.collectionGroup}: ${JSON.stringify(f)}`);
    const key = JSON.stringify([i.collectionGroup, i.queryScope, i.fields]);
    if (seen.has(key)) p.push(`duplicate index ${key}`);
    seen.add(key);
  }
  const rules = readFileSync(join(root, "firestore.rules"), "utf8");
  if (!/^rules_version\s*=\s*'2';/m.test(rules)) p.push("firestore.rules must declare rules_version = '2'");
  if (/allow\s+(read|write|read,\s*write)\s*:\s*if\s+true\s*;/.test(rules)) p.push("firestore.rules contains an unconditional allow");
  const lockPath = join(root, "config-lock.json");
  if (!existsSync(lockPath)) p.push("config-lock.json missing (run npm run sync:write)");
  else {
    const lock = readJson(lockPath);
    if (lock.firebase_project !== PROJECT || lock.database !== DATABASE) p.push("config-lock.json names the wrong Firebase project or database");
    const h = fileHashes(root);
    for (const f of MANAGED) if (lock.files?.[f] !== h[f]) p.push(`config-lock.json hash of ${f} is stale (run npm run sync:write)`);
  }
  return p;
}
