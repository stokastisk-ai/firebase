#!/usr/bin/env node
// Single source of truth: THIS repository owns firestore.rules and firestore.indexes.json. The Enigma repository keeps byte-identical copies under
// firebase/ (its emulator tests and local development need them) plus firebase/config-lock.json with their SHA-256.
//
//   node scripts/sync-enigma-config.mjs --check [--enigma DIR]   # fail on any drift (CI)
//   node scripts/sync-enigma-config.mjs --write [--enigma DIR]   # refresh config-lock.json here and copy files + lock into Enigma
//
// DIR defaults to $ENIGMA_DIR, then ../Project-Enigma. No absolute paths are assumed; CI checks Enigma out next to this repository.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DATABASE, MANAGED, PROJECT, ROOT, fileHashes } from "./lib.mjs";

const args = process.argv.slice(2);
const mode = args.includes("--write") ? "write" : "check";
const i = args.indexOf("--enigma");
const enigma = resolve(i >= 0 ? args[i + 1] : process.env.ENIGMA_DIR ?? join(ROOT, "..", "Project-Enigma"));
const dest = join(enigma, "firebase");
if (!existsSync(dest)) { console.error(`Enigma checkout not found: ${dest}`); process.exit(2); }

const lock = () => ({ source: "stokastisk-ai/firebase", firebase_project: PROJECT, database: DATABASE, files: fileHashes(ROOT) });
const text = (o) => JSON.stringify(o, null, 2) + "\n";

if (mode === "write") {
  writeFileSync(join(ROOT, "config-lock.json"), text(lock()));
  for (const f of MANAGED) copyFileSync(join(ROOT, f), join(dest, f));
  copyFileSync(join(ROOT, "config-lock.json"), join(dest, "config-lock.json"));
  console.log("synced", MANAGED.join(", "), "+ config-lock.json ->", dest);
  process.exit(0);
}
const problems = [];
const here = fileHashes(ROOT), there = fileHashes(dest);
for (const f of MANAGED) if (here[f] !== there[f]) problems.push(`${f} differs between stokastisk-ai/firebase and enigma/firebase (rules or index drift)`);
const lp = join(dest, "config-lock.json");
if (!existsSync(lp)) problems.push("enigma/firebase/config-lock.json missing");
else if (readFileSync(lp, "utf8") !== text(lock())) problems.push("enigma/firebase/config-lock.json does not match this repository");
const rc = JSON.parse(readFileSync(join(enigma, ".firebaserc"), "utf8"));
if (rc.projects?.default !== PROJECT) problems.push(`enigma .firebaserc default project is ${rc.projects?.default}, expected ${PROJECT}`);
const efb = JSON.parse(readFileSync(join(enigma, "firebase.json"), "utf8"));
if (efb.firestore?.database !== DATABASE || efb.firestore?.rules !== "firebase/firestore.rules" || efb.firestore?.indexes !== "firebase/firestore.indexes.json")
  problems.push("enigma firebase.json firestore section no longer points at the synced copies");
for (const p of problems) console.error("  -", p);
console.log(problems.length ? `drift: ${problems.length} problem(s)` : `no drift (${MANAGED.join(", ")} identical; project ${PROJECT})`);
process.exit(problems.length ? 1 : 0);
