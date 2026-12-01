// Additive index deployment to engima-60fb0 ONLY (see scripts/lib/deploy.ts). Without --yes it prints the plan and changes nothing.
// Steps: validate config -> verify target -> read production indexes (GET) -> refuse if production has indexes the manifest lacks ->
// firebase deploy --only firestore:indexes --project engima-60fb0 --non-interactive (never --force) -> verify-production reports READY state.
import { join } from "node:path";
import { main, parseArgs } from "./lib/cli.ts";
import { ROOT } from "./lib/constants.ts";
import { DEPLOY_ARGS, assertSafeDeployArgs, deployTargetProblems, planIndexDeploy } from "./lib/deploy.ts";
import { firebaseCli, run } from "./lib/exec.ts";
import { readJsonFile } from "./lib/json.ts";
import { listLiveIndexes, nodeFetcher, ownerAccessToken } from "./lib/production.ts";
import { parseIndexManifest } from "./lib/schema.ts";
import { validate } from "./lib/validate.ts";

await main(async () => {
  const a = parseArgs(process.argv.slice(2), { flags: ["--yes"] });
  const problems = [...validate(), ...deployTargetProblems()];
  if (problems.length) {
    for (const p of problems) console.error("  -", p);
    console.error("refusing to deploy: configuration invalid");
    return 1;
  }
  const manifest = parseIndexManifest(readJsonFile(join(ROOT, "firestore.indexes.json")));
  const plan = planIndexDeploy(manifest, await listLiveIndexes(nodeFetcher, ownerAccessToken()));
  for (const k of plan.toCreate) console.log("  CREATE   ", k);
  for (const k of plan.extraInProduction) console.log("  PROD-ONLY", k);
  if (plan.refused) {
    console.error(`refusing to deploy: ${plan.reason ?? ""}`);
    return 1;
  }
  assertSafeDeployArgs(DEPLOY_ARGS);
  if (!a.flags.has("--yes")) {
    console.log(`plan only (${plan.toCreate.length} to create). Re-run with --yes to execute: firebase ${DEPLOY_ARGS.join(" ")}`);
    return 0;
  }
  const r = run(firebaseCli(), DEPLOY_ARGS, { inherit: true });
  if (r.code !== 0) {
    console.error(`firebase deploy failed (${r.error ?? (r.signal ? `signal ${r.signal}` : `exit ${String(r.code)}`)})`);
    return 1;
  }
  console.log("submitted. Index builds are asynchronous: run `npm run verify:production` until every index is READY.");
  return 0;
});
