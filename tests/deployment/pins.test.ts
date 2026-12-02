// Declared runtime requirement and cross-repository pin (no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import semver from "semver";
import { ROOT } from "../../scripts/lib/constants.ts";
import { isRecord, readJsonFile } from "../../scripts/lib/json.ts";

function record(v: unknown, what: string): Record<string, unknown> {
  assert.ok(isRecord(v), `${what} must be an object`);
  return v;
}
const pkg = record(readJsonFile(join(ROOT, "package.json")), "package.json");
const declared = String(record(pkg.engines, "engines").node);

test("the declared minimum Node.js version is accepted by every required locked dependency", () => {
  const min = semver.minVersion(declared);
  assert.ok(min, `unreadable engines.node ${declared}`);
  const rejecting: string[] = [];
  for (const [path, meta] of Object.entries(record(record(readJsonFile(join(ROOT, "package-lock.json")), "lock").packages, "packages"))) {
    const m = record(meta, path);
    if (path === "" || m.optional === true || m.peer === true || !isRecord(m.engines) || typeof m.engines.node !== "string") continue;
    if (!semver.satisfies(min, m.engines.node)) rejecting.push(`${path} needs ${m.engines.node}`);
  }
  assert.deepEqual(rejecting, [], `engines.node ${declared} promises more than the dependencies support`);
});

test("CI tests the declared minimum itself, not only the newest release", () => {
  const min = semver.minVersion(declared);
  assert.ok(min);
  assert.ok(readFileSync(join(ROOT, ".github", "workflows", "validate.yml"), "utf8").includes(`"${min.version}"`));
});

test("the Enigma pin is a single immutable commit SHA", () => {
  assert.match(readFileSync(join(ROOT, ".github", "enigma-ref"), "utf8"), /^[0-9a-f]{40}\n$/);
});
