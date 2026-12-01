// Read-only production verification, exercised against an in-memory fake of the Firestore Admin API (no network, no credentials).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../scripts/lib/constants.ts";
import { ValidationError } from "../../scripts/lib/json.ts";
import { compareManifestToLive, indexesUrl, listLiveIndexes, ownerAccessToken, type Fetcher } from "../../scripts/lib/production.ts";
import { parseIndexManifest, parseLiveIndexPage } from "../../scripts/lib/schema.ts";
import { readJson } from "./helpers.ts";

const manifest = parseIndexManifest(readJson(join(ROOT, "firestore.indexes.json")));
const apiIndex = (n: number, state = "READY"): Record<string, unknown> => {
  const i = manifest.indexes[n];
  assert.ok(i);
  return { name: `projects/engima-60fb0/databases/(default)/collectionGroups/${i.collectionGroup}/indexes/i${String(n)}`, queryScope: i.queryScope, state,
    fields: [...i.fields, { fieldPath: "__name__", order: "ASCENDING" }] };
};

function fake(pages: unknown[], calls: { url: string; method: string }[], status = 200): Fetcher {
  let n = 0;
  return (url, init) => {
    calls.push({ url, method: init.method });
    const body = pages[n++];
    return Promise.resolve({ status, text: () => Promise.resolve(typeof body === "string" ? body : JSON.stringify(body)) });
  };
}

test("listing issues only GETs, scoped to engima-60fb0/(default), and follows pagination", async () => {
  const calls: { url: string; method: string }[] = [];
  const all = manifest.indexes.map((_, n) => apiIndex(n));
  const live = await listLiveIndexes(fake([{ indexes: all.slice(0, 4), nextPageToken: "p2" }, { indexes: all.slice(4) }], calls), "synthetic-token");
  assert.equal(live.length, manifest.indexes.length);
  assert.equal(calls.length, 2);
  for (const c of calls) {
    assert.equal(c.method, "GET");
    assert.ok(c.url.startsWith("https://firestore.googleapis.com/v1/projects/engima-60fb0/databases/(default)/collectionGroups/-/indexes"), c.url);
  }
  assert.ok(calls[1]?.url.includes("pageToken=p2"));
  const report = compareManifestToLive(manifest, live);
  assert.equal(report.ok, true);
  assert.equal(report.ready.length, manifest.indexes.length);
});

test("missing, building and production-only indexes are reported (and never deleted)", async () => {
  const pages = [{ indexes: [...manifest.indexes.slice(2).map((_, k) => apiIndex(k + 2, k === 0 ? "CREATING" : "READY")),
    { name: "projects/engima-60fb0/databases/(default)/collectionGroups/legacy/indexes/z", queryScope: "COLLECTION", state: "READY",
      fields: [{ fieldPath: "a", order: "ASCENDING" }, { fieldPath: "b", order: "ASCENDING" }] }] }];
  const r = compareManifestToLive(manifest, await listLiveIndexes(fake(pages, []), "t"));
  assert.equal(r.ok, false);
  assert.equal(r.missingInProduction.length, 2);
  assert.deepEqual(r.notReady.map((x) => x.state), ["CREATING"]);
  assert.equal(r.extraInProduction.length, 1);
});

test("malformed or failing API responses are errors, not empty successes", async () => {
  await assert.rejects(listLiveIndexes(fake(["<html>"], []), "t"), ValidationError);
  await assert.rejects(listLiveIndexes(fake([{ indexes: [{ name: "x" }] }], []), "t"), ValidationError);
  await assert.rejects(listLiveIndexes(fake([{ error: { status: "PERMISSION_DENIED" } }], [], 403), "t"), /HTTP 403 PERMISSION_DENIED/);
  assert.throws(() => parseLiveIndexPage({ indexes: [{ ...apiIndex(0), state: "WEIRD" }] }), /unknown state/);
});

test("only engima-60fb0/(default) can be inspected", () => {
  assert.throws(() => indexesUrl("enigma-60fb0"), /refusing/);
  assert.throws(() => indexesUrl("engima-60fb0", "staging"), /refusing/);
});

test("owner token: read from the CLI store, refreshed when about to expire, error when absent", () => {
  const d = mkdtempSync(join(tmpdir(), "cfg-"));
  const path = join(d, "firebase-tools.json");
  const now = (): number => 1_000_000;
  writeFileSync(path, JSON.stringify({ tokens: { access_token: "synthetic-a", expires_at: 1_000_000 + 3_600_000 } }));
  let refreshed = 0;
  assert.equal(ownerAccessToken({ configstore: path, now, refresh: () => { refreshed++; } }), "synthetic-a");
  assert.equal(refreshed, 0);
  writeFileSync(path, JSON.stringify({ tokens: { access_token: "synthetic-old", expires_at: 1_000_000 + 10_000 } }));
  assert.equal(ownerAccessToken({ configstore: path, now, refresh: () => { refreshed++; writeFileSync(path, JSON.stringify({ tokens: { access_token: "synthetic-new", expires_at: 9e12 } })); } }), "synthetic-new");
  assert.equal(refreshed, 1);
  writeFileSync(path, "not json");
  assert.throws(() => ownerAccessToken({ configstore: path, now, refresh: () => undefined }), /no valid owner login/);
});
