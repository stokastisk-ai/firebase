/** Every problem with a repository's Firebase configuration; an empty list means valid. No network. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DATABASE, LOCK_SOURCE, MANAGED_FILES, PROJECT, ROOT } from "./constants.ts";
import { fileHashes } from "./hash.ts";
import { readJsonFile, ValidationError } from "./json.ts";
import { REQUIRED_INDEXES } from "./required-indexes.ts";
import { indexKey, parseConfigLock, parseFirebaseJson, parseFirebaserc, parseIndexManifest, type IndexManifest } from "./schema.ts";

function attempt<T>(problems: string[], f: () => T): T | null {
  try {
    return f();
  } catch (e) {
    if (e instanceof ValidationError) problems.push(...e.problems.map((p) => `${e.source}: ${p}`));
    else problems.push(e instanceof Error ? e.message : String(e));
    return null;
  }
}

export function manifestProblems(m: IndexManifest): string[] {
  const out: string[] = [];
  const keys = new Set<string>();
  for (const i of m.indexes) {
    const k = indexKey(i);
    if (keys.has(k)) out.push(`duplicate index ${k}`);
    keys.add(k);
  }
  for (const { index, usedBy } of REQUIRED_INDEXES)
    if (!keys.has(indexKey(index))) out.push(`required index missing or with a wrong field order/direction: ${indexKey(index)} (${usedBy})`);
  return out;
}

export function validate(root: string = ROOT): string[] {
  const p: string[] = [];
  const fb = attempt(p, () => parseFirebaseJson(readJsonFile(join(root, "firebase.json"))));
  if (fb) {
    const extra = fb.topLevelKeys.filter((k) => k !== "firestore" && k !== "emulators");
    if (extra.length) p.push(`firebase.json may only configure firestore (+ emulators); found ${extra.join(", ")}: hosting is deployed from the Enigma repository`);
    if (fb.firestore.database !== DATABASE) p.push(`firebase.json firestore.database must be ${DATABASE}, found ${fb.firestore.database}`);
    if (fb.firestore.rules !== "firestore.rules" || fb.firestore.indexes !== "firestore.indexes.json") p.push("firebase.json must point at firestore.rules and firestore.indexes.json");
  }
  const rc = attempt(p, () => parseFirebaserc(readJsonFile(join(root, ".firebaserc"))));
  if (rc && (rc.projects.default !== PROJECT || Object.keys(rc.projects).length !== 1)) p.push(`.firebaserc must have exactly one project alias, default = ${PROJECT}`);
  const m = attempt(p, () => parseIndexManifest(readJsonFile(join(root, "firestore.indexes.json"))));
  if (m) p.push(...manifestProblems(m));
  const rules = readFileSync(join(root, "firestore.rules"), "utf8");
  if (!/^rules_version\s*=\s*'2';/m.test(rules)) p.push("firestore.rules must declare rules_version = '2'");
  if (!/service\s+cloud\.firestore\s*\{/.test(rules)) p.push("firestore.rules must declare service cloud.firestore");
  if (/allow\s+[a-z, ]+:\s*if\s+true\s*;/.test(rules)) p.push("firestore.rules contains an unconditional allow");
  const lockPath = join(root, "config-lock.json");
  if (!existsSync(lockPath)) p.push("config-lock.json missing (run npm run sync:write)");
  else {
    const lock = attempt(p, () => parseConfigLock(readJsonFile(lockPath)));
    if (lock) {
      if (lock.firebase_project !== PROJECT || lock.database !== DATABASE) p.push("config-lock.json names the wrong Firebase project or database");
      if (lock.source !== LOCK_SOURCE) p.push(`config-lock.json source must be ${LOCK_SOURCE}`);
      const h = fileHashes(root);
      for (const f of MANAGED_FILES) if (lock.files[f] !== h[f]) p.push(`config-lock.json hash of ${f} is stale (run npm run sync:write)`);
    }
  }
  return p;
}
