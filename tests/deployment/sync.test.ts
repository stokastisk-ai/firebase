// Cross-repository synchronisation: lock compatibility, Enigma checkout discovery, drift detection, explicit write.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../scripts/lib/constants.ts";
import { driftProblems, EnigmaCheckoutError, enigmaCheckoutProblems, locateEnigma, lockText, writeSync } from "../../scripts/lib/sync.ts";
import { enigmaCopy, repoCopy, writeJson } from "./helpers.ts";

test("the TypeScript lock text is byte-identical to the committed config-lock.json (hash compatibility with v1 locks)", () => {
  assert.equal(lockText(ROOT), readFileSync(join(ROOT, "config-lock.json"), "utf8"));
});

test("a matching Enigma checkout has no drift; editing its rules copy is drift", () => {
  const e = enigmaCopy();
  assert.deepEqual(driftProblems(e), []);
  writeFileSync(join(e, "firebase", "firestore.rules"), "rules_version = '2';\n");
  assert.ok(driftProblems(e).some((p) => p.includes("firestore.rules differs")));
});

test("a stale Enigma lock is drift", () => {
  const e = enigmaCopy();
  writeFileSync(join(e, "firebase", "config-lock.json"), "{}\n");
  assert.ok(driftProblems(e).some((p) => p.includes("config-lock.json does not match")));
});

test("missing or incompatible Enigma checkouts are reported, never synced into", () => {
  const empty = mkdtempSync(join(tmpdir(), "notenigma-"));
  assert.ok(enigmaCheckoutProblems(join(empty, "nope")).includes("directory does not exist"));
  assert.ok(enigmaCheckoutProblems(empty).some((p) => p.startsWith("missing")));
  assert.throws(() => locateEnigma(empty), EnigmaCheckoutError);
  const wrongProject = enigmaCopy();
  writeJson(join(wrongProject, ".firebaserc"), { projects: { default: "enigma-60fb0" } });
  assert.ok(enigmaCheckoutProblems(wrongProject).some((p) => p.includes("default project")));
  const moved = enigmaCopy();
  writeJson(join(moved, "firebase.json"), { firestore: { database: "(default)", rules: "firestore.rules", indexes: "firestore.indexes.json" } });
  assert.ok(enigmaCheckoutProblems(moved).some((p) => p.includes("no longer points")));
  assert.throws(() => writeSync(moved, repoCopy()), EnigmaCheckoutError);
  const broken = enigmaCopy();
  writeFileSync(join(broken, "firebase.json"), "{");
  assert.ok(enigmaCheckoutProblems(broken).some((p) => p.includes("malformed JSON")));
  rmSync(empty, { recursive: true });
});

test("discovery order: --enigma, then ENIGMA_DIR, then ../Project-Enigma", () => {
  const a = enigmaCopy(), b = enigmaCopy();
  assert.equal(locateEnigma(a, { ENIGMA_DIR: b }), a);
  assert.equal(locateEnigma(undefined, { ENIGMA_DIR: b }), b);
  assert.throws(() => locateEnigma(undefined, {}, mkdtempSync(join(tmpdir(), "lonely-"))), EnigmaCheckoutError);
});

test("writeSync copies both files and the lock, after which there is no drift", () => {
  const root = repoCopy(), e = enigmaCopy();
  writeFileSync(join(root, "firestore.rules"), readFileSync(join(root, "firestore.rules"), "utf8") + "// synced change\n");
  assert.ok(driftProblems(e, root).length > 0);
  const written = writeSync(e, root);
  assert.equal(written.length, 4);
  assert.deepEqual(driftProblems(e, root), []);
  assert.equal(readFileSync(join(root, "config-lock.json"), "utf8"), lockText(root));
});
