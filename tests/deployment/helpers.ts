import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../scripts/lib/constants.ts";

export const CONFIG_FILES = ["firebase.json", ".firebaserc", "firestore.rules", "firestore.indexes.json", "config-lock.json"] as const;

/** A throw-away copy of this repository's Firebase configuration. */
export function repoCopy(): string {
  const d = mkdtempSync(join(tmpdir(), "fbcfg-"));
  for (const f of CONFIG_FILES) cpSync(join(ROOT, f), join(d, f));
  return d;
}

/** A minimal synthetic Enigma checkout whose firebase/ copies match this repository (or not, if mutated afterwards). */
export function enigmaCopy(): string {
  const d = mkdtempSync(join(tmpdir(), "enigma-"));
  mkdirSync(join(d, "firebase"));
  writeFileSync(join(d, ".firebaserc"), JSON.stringify({ projects: { default: "engima-60fb0" } }));
  writeFileSync(join(d, "firebase.json"), JSON.stringify({ firestore: { database: "(default)", rules: "firebase/firestore.rules", indexes: "firebase/firestore.indexes.json" }, hosting: { public: "apps/web/out" } }));
  for (const f of ["firestore.rules", "firestore.indexes.json", "config-lock.json"]) cpSync(join(ROOT, f), join(d, "firebase", f));
  return d;
}

export const readJson = (p: string): unknown => JSON.parse(readFileSync(p, "utf8")) as unknown;
export const writeJson = (p: string, v: unknown): void => { writeFileSync(p, JSON.stringify(v)); };
