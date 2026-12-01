// Credential-pattern scan: tracked files (default), --staged (what is about to be committed) or --history (every blob in every ref).
// Prints file:line and the pattern NAME; never the matched value. --json prints the typed result.
import { main, parseArgs } from "./lib/cli.ts";
import { scanRepository, type ScanMode } from "./lib/secrets.ts";

await main(() => {
  const a = parseArgs(process.argv.slice(2), { flags: ["--staged", "--history", "--json"] });
  const mode: ScanMode = a.flags.has("--history") ? "history" : a.flags.has("--staged") ? "staged" : "tracked";
  const r = scanRepository(mode);
  if (a.flags.has("--json")) console.log(JSON.stringify(r, null, 2));
  else for (const f of r.findings) console.error(`${f.commit ? `${f.commit}:` : ""}${f.file}:${f.line}: ${f.pattern}`);
  console.log(`secret scan (${mode}): ${r.filesScanned} file(s), ${r.findings.length} finding(s)`);
  return r.findings.length ? 1 : 0;
});
