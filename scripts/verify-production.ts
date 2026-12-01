// READ-ONLY: every index in the manifest is deployed in engima-60fb0/(default) and READY; production-only indexes are listed (never deleted).
// Owner workstation only (uses the Firebase CLI login). --json prints the typed VerifyReport. Exit 0 = all READY, 1 = not, 2 = error.
import { join } from "node:path";
import { main, parseArgs } from "./lib/cli.ts";
import { ROOT } from "./lib/constants.ts";
import { readJsonFile } from "./lib/json.ts";
import { compareManifestToLive, listLiveIndexes, nodeFetcher, ownerAccessToken } from "./lib/production.ts";
import { parseIndexManifest } from "./lib/schema.ts";

await main(async () => {
  const a = parseArgs(process.argv.slice(2), { flags: ["--json"], values: ["--manifest"] });
  const manifest = parseIndexManifest(readJsonFile(a.values.get("--manifest") ?? join(ROOT, "firestore.indexes.json")));
  const report = compareManifestToLive(manifest, await listLiveIndexes(nodeFetcher, ownerAccessToken()));
  if (a.flags.has("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`${report.project}/${report.database}: ${report.ready.length}/${report.manifestIndexes} manifest indexes READY, ${report.liveIndexes} deployed`);
    for (const k of report.missingInProduction) console.log("  MISSING   ", k);
    for (const n of report.notReady) console.log(`  ${n.state.padEnd(10)}`, n.index);
    for (const k of report.extraInProduction) console.log("  PROD-ONLY ", k, "(kept; reconcile into the manifest)");
  }
  return report.ok ? 0 : 1;
});
