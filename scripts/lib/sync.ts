/**
 * Single source of truth: THIS repository owns firestore.rules and firestore.indexes.json. stokastisk-ai/enigma keeps byte-identical copies under
 * firebase/ plus firebase/config-lock.json. The lock text is produced by lockText() and must stay byte-compatible with existing locks.
 */
import { copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DATABASE, LOCK_SOURCE, MANAGED_FILES, PROJECT, ROOT } from "./constants.ts";
import { fileHashes } from "./hash.ts";
import { readJsonFile, ValidationError } from "./json.ts";
import { parseFirebaseJson, parseFirebaserc } from "./schema.ts";

export class EnigmaCheckoutError extends Error {
  override readonly name = "EnigmaCheckoutError";
}

/** Exactly the bytes `JSON.stringify(lock, null, 2) + "\n"` with key order source, firebase_project, database, files (compatible with v1 locks). */
export function lockText(root: string = ROOT): string {
  return JSON.stringify({ source: LOCK_SOURCE, firebase_project: PROJECT, database: DATABASE, files: fileHashes(root) }, null, 2) + "\n";
}

/** --enigma DIR, then $ENIGMA_DIR, then ../Project-Enigma next to this repository. Throws if it is not a usable Enigma checkout. */
export function locateEnigma(explicit: string | undefined, env: NodeJS.ProcessEnv = process.env, root: string = ROOT): string {
  const dir = resolve(explicit ?? env.ENIGMA_DIR ?? join(root, "..", "Project-Enigma"));
  const problems = enigmaCheckoutProblems(dir);
  if (problems.length) throw new EnigmaCheckoutError(`not a usable Enigma checkout (${dir}): ${problems.join("; ")}`);
  return dir;
}

export function enigmaCheckoutProblems(dir: string): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return ["directory does not exist"];
  const p: string[] = [];
  for (const f of ["firebase.json", ".firebaserc", "firebase"]) if (!existsSync(join(dir, f))) p.push(`missing ${f}`);
  if (p.length) return p;
  try {
    const fb = parseFirebaseJson(readJsonFile(join(dir, "firebase.json")));
    if (fb.firestore.database !== DATABASE || fb.firestore.rules !== "firebase/firestore.rules" || fb.firestore.indexes !== "firebase/firestore.indexes.json")
      p.push("firebase.json firestore section no longer points at firebase/firestore.rules and firebase/firestore.indexes.json in (default)");
    if (parseFirebaserc(readJsonFile(join(dir, ".firebaserc"))).projects.default !== PROJECT) p.push(`.firebaserc default project is not ${PROJECT}`);
  } catch (e) {
    p.push(e instanceof ValidationError ? e.message : `unreadable configuration (${e instanceof Error ? e.message : String(e)})`);
  }
  return p;
}

export function driftProblems(enigma: string, root: string = ROOT): string[] {
  const p = enigmaCheckoutProblems(enigma);
  if (p.length) return p;
  const dest = join(enigma, "firebase");
  for (const f of MANAGED_FILES) if (!existsSync(join(dest, f))) p.push(`enigma/firebase/${f} missing`);
  if (p.length) return p;
  const here = fileHashes(root), there = fileHashes(dest);
  for (const f of MANAGED_FILES) if (here[f] !== there[f]) p.push(`${f} differs between stokastisk-ai/firebase and enigma/firebase (rules or index drift)`);
  const lp = join(dest, "config-lock.json");
  if (!existsSync(lp)) p.push("enigma/firebase/config-lock.json missing");
  else if (readFileSync(lp, "utf8") !== lockText(root)) p.push("enigma/firebase/config-lock.json does not match this repository");
  return p;
}

/** Refresh config-lock.json here, then copy both managed files and the lock into the Enigma checkout. Returns the files written. */
export function writeSync(enigma: string, root: string = ROOT): string[] {
  const problems = enigmaCheckoutProblems(enigma);
  if (problems.length) throw new EnigmaCheckoutError(problems.join("; "));
  const dest = join(enigma, "firebase");
  writeFileSync(join(root, "config-lock.json"), lockText(root));
  const written: string[] = [join(root, "config-lock.json")];
  for (const f of [...MANAGED_FILES, "config-lock.json"]) {
    copyFileSync(join(root, f), join(dest, f));
    written.push(join(dest, f));
  }
  return written;
}
