// Single source of truth for firestore.rules + firestore.indexes.json (see scripts/lib/sync.ts).
//   tsx scripts/sync-enigma-config.ts --check [--enigma DIR]   fail on any drift (CI)
//   tsx scripts/sync-enigma-config.ts --write [--enigma DIR]   refresh config-lock.json and copy files + lock into Enigma
// DIR defaults to $ENIGMA_DIR, then ../Project-Enigma.
import { main, parseArgs } from "./lib/cli.ts";
import { MANAGED_FILES, PROJECT } from "./lib/constants.ts";
import { driftProblems, locateEnigma, writeSync } from "./lib/sync.ts";

await main(() => {
  const a = parseArgs(process.argv.slice(2), { flags: ["--check", "--write"], values: ["--enigma"] });
  if (a.flags.has("--check") === a.flags.has("--write")) throw new Error("pass exactly one of --check or --write");
  const enigma = locateEnigma(a.values.get("--enigma"));
  if (a.flags.has("--write")) {
    for (const f of writeSync(enigma)) console.log("wrote", f);
    return 0;
  }
  const problems = driftProblems(enigma);
  for (const p of problems) console.error("  -", p);
  console.log(problems.length ? `drift: ${problems.length} problem(s)` : `no drift (${MANAGED_FILES.join(", ")} identical; project ${PROJECT})`);
  return problems.length ? 1 : 0;
});
