// Query -> composite-index coverage. The query catalogue lives next to the queries, in stokastisk-ai/enigma (scripts/audit_firestore_indexes.py);
// this runs it against THIS repository's manifest. Static by default (no credentials); --live adds Enigma's read-only production check.
import { join } from "node:path";
import { main, parseArgs } from "./lib/cli.ts";
import { ROOT } from "./lib/constants.ts";
import { run } from "./lib/exec.ts";
import { locateEnigma } from "./lib/sync.ts";

await main(() => {
  const a = parseArgs(process.argv.slice(2), { flags: ["--live"], values: ["--enigma"] });
  const enigma = locateEnigma(a.values.get("--enigma"));
  const args = [join(enigma, "scripts", "audit_firestore_indexes.py"), "--manifest", join(ROOT, "firestore.indexes.json"), ...(a.flags.has("--live") ? ["--live"] : [])];
  const r = run(process.env.PYTHON ?? "python3", args, { inherit: true });
  if (r.error !== null) throw new Error(`could not run python3: ${r.error}`);
  return r.code ?? 1;
});
