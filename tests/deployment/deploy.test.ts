// Deployment target safeguards and the no-deletion policy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { ROOT } from "../../scripts/lib/constants.ts";
import { assertSafeDeployArgs, DEPLOY_ARGS, deployTargetProblems, planIndexDeploy } from "../../scripts/lib/deploy.ts";
import { parseIndexManifest, type LiveIndex } from "../../scripts/lib/schema.ts";
import { readJson, repoCopy, writeJson } from "./helpers.ts";

const manifest = parseIndexManifest(readJson(join(ROOT, "firestore.indexes.json")));
const live = (state: LiveIndex["state"] = "READY"): LiveIndex[] => manifest.indexes.map((i, n) => ({ ...i, name: `projects/engima-60fb0/databases/(default)/collectionGroups/${i.collectionGroup}/indexes/i${String(n)}`, state }));

test("the only deploy command is additive indexes on engima-60fb0, without --force", () => {
  assert.deepEqual([...DEPLOY_ARGS], ["deploy", "--only", "firestore:indexes", "--project", "engima-60fb0", "--non-interactive"]);
  assert.doesNotThrow(() => { assertSafeDeployArgs(DEPLOY_ARGS); });
  assert.ok(Object.isFrozen(DEPLOY_ARGS));
});

test("unsafe deploy arguments are refused", () => {
  const bad: string[][] = [
    [...DEPLOY_ARGS, "--force"], [...DEPLOY_ARGS, "-f"], [...DEPLOY_ARGS, "--force=true"],
    ["deploy", "--only", "firestore", "--project", "engima-60fb0"], ["deploy", "--only", "firestore:rules", "--project", "engima-60fb0"],
    ["deploy", "--only", "firestore:indexes", "--project", "enigma-60fb0"], ["deploy", "--only", "firestore:indexes"],
    ["deploy", "--only", "firestore:indexes", "--project", "engima-60fb0", "--project", "other"], ["firestore:delete", "--only", "firestore:indexes", "--project", "engima-60fb0"],
  ];
  for (const args of bad) assert.throws(() => { assertSafeDeployArgs(args); }, /unsafe deploy arguments/, args.join(" "));
});

test("the recorded deploy target must be engima-60fb0 / (default)", () => {
  assert.deepEqual(deployTargetProblems(), []);
  const d = repoCopy();
  writeJson(join(d, ".firebaserc"), { projects: { default: "other-project" } });
  const fb = readJson(join(d, "firebase.json")) as { firestore: Record<string, string> };
  fb.firestore.database = "staging";
  writeJson(join(d, "firebase.json"), fb);
  const p = deployTargetProblems(d);
  assert.ok(p.some((x) => x.includes("other-project")) && p.some((x) => x.includes("staging")));
});

test("refuses to deploy while production has an index the manifest lacks (never deletes production indexes)", () => {
  const extra: LiveIndex = { collectionGroup: "legacy", queryScope: "COLLECTION", fields: [{ fieldPath: "a", order: "ASCENDING" }, { fieldPath: "b", order: "DESCENDING" }],
    name: "projects/engima-60fb0/databases/(default)/collectionGroups/legacy/indexes/x", state: "READY" };
  const plan = planIndexDeploy(manifest, [...live(), extra]);
  assert.equal(plan.refused, true);
  assert.equal(plan.extraInProduction.length, 1);
  assert.match(plan.reason ?? "", /never deletes/);
});

test("a manifest index absent from production is planned as a creation", () => {
  const all = live();
  const plan = planIndexDeploy(manifest, all.slice(1));
  assert.equal(plan.refused, false);
  assert.equal(plan.toCreate.length, 1);
  assert.deepEqual(planIndexDeploy(manifest, all), { toCreate: [], extraInProduction: [], refused: false, reason: null });
});
