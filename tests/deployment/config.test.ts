// Configuration invariants and typed parsing (no emulator, no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, validate } from "../../scripts/lib.ts";
import { ValidationError } from "../../scripts/lib/json.ts";
import { parseConfigLock, parseFirebaseJson, parseFirebaserc, parseIndexManifest } from "../../scripts/lib/schema.ts";
import { readJson, repoCopy, writeJson } from "./helpers.ts";

type Raw = { indexes: { collectionGroup: string; queryScope: string; fields: { fieldPath: string; order?: string }[] }[]; fieldOverrides: unknown[] };
const manifestOf = (d: string): Raw => readJson(join(d, "firestore.indexes.json")) as Raw;
const telemetryDesc = (i: Raw["indexes"][number]): boolean =>
  i.collectionGroup === "telemetry" && i.fields[0]?.fieldPath === "projectId" && i.fields[1]?.fieldPath === "lastAt" && i.fields[1].order === "DESCENDING";

// ---------------------------------------------------------------- the five original invariants
test("this repository's configuration is valid", () => { assert.deepEqual(validate(), []); });

test("a differently spelled project is rejected", () => {
  const d = repoCopy();
  writeJson(join(d, ".firebaserc"), { projects: { default: "enigma-60fb0" } });
  assert.ok(validate(d).some((p) => p.includes(".firebaserc")));
});

test("an edited manifest without a refreshed lock is drift", () => {
  const d = repoCopy();
  const ix = manifestOf(d);
  ix.indexes.pop();
  writeJson(join(d, "firestore.indexes.json"), ix);
  assert.ok(validate(d).some((p) => p.includes("stale")));
});

test("hosting must not be configured here", () => {
  const d = repoCopy();
  const fb = readJson(join(d, "firebase.json")) as Record<string, unknown>;
  writeJson(join(d, "firebase.json"), { ...fb, hosting: { public: "out" } });
  assert.ok(validate(d).some((p) => p.includes("hosting")));
});

test("the telemetry window index (projectId ASC, lastAt DESC) is present", () => {
  const ix = manifestOf(ROOT);
  assert.ok(ix.indexes.some((i) => i.collectionGroup === "telemetry" && JSON.stringify(i.fields) === JSON.stringify([{ fieldPath: "projectId", order: "ASCENDING" }, { fieldPath: "lastAt", order: "DESCENDING" }])));
});

// ---------------------------------------------------------------- required indexes (both telemetry directions)
test("both telemetry directions are required: dropping the DESC or the ASC index is a validation error", () => {
  for (const order of ["DESCENDING", "ASCENDING"]) {
    const d = repoCopy();
    const ix = manifestOf(d);
    ix.indexes = ix.indexes.filter((i) => !(i.collectionGroup === "telemetry" && i.fields[0]?.fieldPath === "projectId" && i.fields[1]?.order === order));
    writeJson(join(d, "firestore.indexes.json"), ix);
    assert.ok(validate(d).some((p) => p.includes("required index missing") && p.includes(order)), order);
  }
});

test("an index with a flipped direction is not accepted as the required one", () => {
  const d = repoCopy();
  const ix = manifestOf(d);
  const t = ix.indexes.find(telemetryDesc);
  assert.ok(t?.fields[1]);
  t.fields[1].order = "ASCENDING";                                                   // now a duplicate of the ASC index, and DESC is gone
  writeJson(join(d, "firestore.indexes.json"), ix);
  const p = validate(d);
  assert.ok(p.some((x) => x.includes("duplicate index")));
  assert.ok(p.some((x) => x.includes("required index missing") && x.includes("DESCENDING")));
});

test("a composite index field without order/arrayConfig, or with an invalid direction, is rejected", () => {
  for (const bad of [{ fieldPath: "lastAt" }, { fieldPath: "lastAt", order: "DESC" }, { fieldPath: "", order: "ASCENDING" }, { fieldPath: "x", order: "ASCENDING", arrayConfig: "CONTAINS" }]) {
    assert.throws(() => parseIndexManifest({ indexes: [{ collectionGroup: "t", queryScope: "COLLECTION", fields: [{ fieldPath: "a", order: "ASCENDING" }, bad] }], fieldOverrides: [] }), ValidationError);
  }
  assert.throws(() => parseIndexManifest({ indexes: [{ collectionGroup: "t", queryScope: "COLLECTION", fields: [{ fieldPath: "a", order: "ASCENDING" }] }] }), /at least 2 fields/);
  assert.throws(() => parseIndexManifest({ indexes: [{ collectionGroup: "t", queryScope: "DATABASE", fields: [] }] }), /queryScope/);
});

test("the real manifest parses into typed indexes and field overrides", () => {
  const m = parseIndexManifest(readJson(join(ROOT, "firestore.indexes.json")));
  assert.equal(m.indexes.length, 9);
  assert.ok(m.fieldOverrides.some((o) => o.collectionGroup === "members" && o.indexes.some((i) => i.queryScope === "COLLECTION_GROUP")));
});

// ---------------------------------------------------------------- typed parsing of firebase.json / .firebaserc / lock
test("invalid project ids are rejected by the .firebaserc parser", () => {
  for (const id of ["", "Engima-60fb0", "e", "engima_60fb0", "60fb0-engima", "engima-60fb0-", 42, null]) assert.throws(() => parseFirebaserc({ projects: { default: id } }), ValidationError, String(id));
  assert.deepEqual(parseFirebaserc({ projects: { default: "engima-60fb0" } }).projects, { default: "engima-60fb0" });
});

test("a non-(default) database is rejected", () => {
  const d = repoCopy();
  const fb = readJson(join(d, "firebase.json")) as { firestore: Record<string, string> };
  fb.firestore.database = "staging";
  writeJson(join(d, "firebase.json"), fb);
  assert.ok(validate(d).some((p) => p.includes("firestore.database must be (default)")));
  assert.throws(() => parseFirebaseJson({ firestore: { database: 1, rules: "r", indexes: "i" } }), ValidationError);
});

test("malformed external JSON is a ValidationError, never a crash with a partial object", () => {
  const d = repoCopy();
  writeFileSync(join(d, "firestore.indexes.json"), "{ \"indexes\": [ ");
  assert.ok(validate(d).some((p) => p.includes("malformed JSON")));
  for (const v of [null, [], "x", 3, { indexes: "nope" }]) assert.throws(() => parseIndexManifest(v), ValidationError);
});

test("config-lock.json is validated and its hashes must match the files", () => {
  const lock = parseConfigLock(readJson(join(ROOT, "config-lock.json")));
  assert.equal(lock.firebase_project, "engima-60fb0");
  assert.throws(() => parseConfigLock({ ...lock, files: { ...lock.files, "firestore.rules": "ABC" } }), /sha256/);
  assert.throws(() => parseConfigLock({ ...lock, files: { ...lock.files, "other.json": "0".repeat(64) } }), /unmanaged/);
  const d = repoCopy();
  writeFileSync(join(d, "firestore.rules"), readFileSync(join(d, "firestore.rules"), "utf8") + "\n// changed\n");
  assert.ok(validate(d).some((p) => p.includes("hash of firestore.rules is stale")));
});

test("rules sanity: an unconditional allow is rejected", () => {
  const d = repoCopy();
  writeFileSync(join(d, "firestore.rules"), readFileSync(join(d, "firestore.rules"), "utf8").replace("match /databases/{database}/documents {", "match /databases/{database}/documents {\n    allow read, write: if true;"));
  assert.ok(validate(d).some((p) => p.includes("unconditional allow")));
});
