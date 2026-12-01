// Configuration invariants (no emulator, no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, validate } from "../../scripts/lib.mjs";

const copy = () => {
  const d = mkdtempSync(join(tmpdir(), "fbcfg-"));
  for (const f of ["firebase.json", ".firebaserc", "firestore.rules", "firestore.indexes.json", "config-lock.json"]) cpSync(join(ROOT, f), join(d, f));
  return d;
};

test("this repository's configuration is valid", () => assert.deepEqual(validate(), []));

test("a differently spelled project is rejected", () => {
  const d = copy();
  writeFileSync(join(d, ".firebaserc"), JSON.stringify({ projects: { default: "enigma-60fb0" } }));
  assert.ok(validate(d).some((p) => p.includes(".firebaserc")));
});

test("an edited manifest without a refreshed lock is drift", () => {
  const d = copy();
  const ix = JSON.parse(readFileSync(join(d, "firestore.indexes.json"), "utf8"));
  ix.indexes.pop();
  writeFileSync(join(d, "firestore.indexes.json"), JSON.stringify(ix));
  assert.ok(validate(d).some((p) => p.includes("stale")));
});

test("hosting must not be configured here", () => {
  const d = copy();
  const fb = JSON.parse(readFileSync(join(d, "firebase.json"), "utf8"));
  fb.hosting = { public: "out" };
  writeFileSync(join(d, "firebase.json"), JSON.stringify(fb));
  assert.ok(validate(d).some((p) => p.includes("hosting")));
});

test("the telemetry window index (projectId ASC, lastAt DESC) is present", () => {
  const ix = JSON.parse(readFileSync(join(ROOT, "firestore.indexes.json"), "utf8"));
  assert.ok(ix.indexes.some((i) => i.collectionGroup === "telemetry" && JSON.stringify(i.fields) === JSON.stringify([{ fieldPath: "projectId", order: "ASCENDING" }, { fieldPath: "lastAt", order: "DESCENDING" }])));
});
