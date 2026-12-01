#!/usr/bin/env node
// Validate this repository's Firebase configuration (project alias, database, manifest shape, rules sanity, lock hashes). No network.
import { validate } from "./lib.mjs";
const problems = validate();
for (const p of problems) console.error("  -", p);
console.log(problems.length ? `config: ${problems.length} problem(s)` : "config: OK");
process.exit(problems.length ? 1 : 0);
