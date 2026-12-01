// Validate this repository's Firebase configuration (project alias, database, manifest shape, required indexes, rules sanity, lock). No network.
import { main } from "./lib/cli.ts";
import { validate } from "./lib/validate.ts";

await main(() => {
  const problems = validate();
  for (const p of problems) console.error("  -", p);
  console.log(problems.length ? `config: ${problems.length} problem(s)` : "config: OK");
  return problems.length ? 1 : 0;
});
