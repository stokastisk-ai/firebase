/**
 * Additive index deployment safeguards. The only deploy command this repository can produce is
 *   firebase deploy --only firestore:indexes --project engima-60fb0 --non-interactive
 * It never carries --force, so the Firebase CLI never deletes a production index; and the plan REFUSES to deploy while production holds an
 * index the manifest lacks (reconcile it into the manifest first), so no deletion prompt can even arise.
 */
import { readJsonFile } from "./json.ts";
import { join } from "node:path";
import { DATABASE, PROJECT, ROOT } from "./constants.ts";
import { indexKey, parseFirebaseJson, parseFirebaserc, type IndexManifest, type LiveIndex } from "./schema.ts";

export const DEPLOY_ARGS: readonly string[] = Object.freeze(["deploy", "--only", "firestore:indexes", "--project", PROJECT, "--non-interactive"]);

export function assertSafeDeployArgs(args: readonly string[]): void {
  const bad: string[] = [];
  if (args.some((a) => a === "--force" || a === "-f" || a.startsWith("--force="))) bad.push("--force is forbidden (it deletes indexes missing from the manifest)");
  const only = args.indexOf("--only");
  if (only < 0 || args[only + 1] !== "firestore:indexes") bad.push("--only must be exactly firestore:indexes");
  const proj = args.indexOf("--project");
  if (proj < 0 || args[proj + 1] !== PROJECT) bad.push(`--project must be exactly ${PROJECT}`);
  if (args.filter((a) => a === "--only" || a === "--project").length !== 2) bad.push("--only and --project must each appear once");
  if (args[0] !== "deploy") bad.push("first argument must be deploy");
  if (bad.length) throw new Error(`unsafe deploy arguments: ${bad.join("; ")}`);
}

/** The target recorded in this repository must be engima-60fb0 / (default) before anything is deployed. */
export function deployTargetProblems(root: string = ROOT): string[] {
  const p: string[] = [];
  const rc = parseFirebaserc(readJsonFile(join(root, ".firebaserc")));
  if (rc.projects.default !== PROJECT) p.push(`.firebaserc default is ${String(rc.projects.default)}, expected ${PROJECT}`);
  const fb = parseFirebaseJson(readJsonFile(join(root, "firebase.json")));
  if (fb.firestore.database !== DATABASE) p.push(`firebase.json targets database ${fb.firestore.database}, expected ${DATABASE}`);
  return p;
}

export interface DeployPlan { readonly toCreate: readonly string[]; readonly extraInProduction: readonly string[]; readonly refused: boolean; readonly reason: string | null }

export function planIndexDeploy(manifest: IndexManifest, live: readonly LiveIndex[]): DeployPlan {
  const liveKeys = new Set(live.map(indexKey));
  const wanted = new Set(manifest.indexes.map(indexKey));
  const toCreate = [...wanted].filter((k) => !liveKeys.has(k));
  const extra = [...liveKeys].filter((k) => !wanted.has(k));
  return extra.length
    ? { toCreate, extraInProduction: extra, refused: true, reason: "production has indexes the manifest lacks: add them to firestore.indexes.json (this tool never deletes indexes)" }
    : { toCreate, extraInProduction: [], refused: false, reason: null };
}
