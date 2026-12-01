#!/usr/bin/env node
// Credential-pattern scan over the files git tracks (or is about to commit). Prints file:line and the pattern name, never the match itself.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PATTERNS = {
  enigma_runtime_key: /efb1\.[A-Za-z0-9_-]{16,}/,
  private_key_block: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  service_account_json: /"type"\s*:\s*"service_account"/,
  google_refresh_token: /\b1\/\/[0-9A-Za-z_-]{30,}|\bAMf-v[A-Za-z0-9_-]{20,}/,
  google_oauth_client_secret: /GOCSPX-[A-Za-z0-9_-]{20,}/,
  github_token: /\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/,
  aws_access_key: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  jwt: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
};
const staged = process.argv.includes("--staged");
const files = execFileSync("git", staged ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR"] : ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
let hits = 0;
for (const f of files) {
  if (f === "scripts/scan-secrets.mjs") continue;                     // the pattern list itself
  let text;
  try { text = readFileSync(f, "utf8"); } catch { continue; }
  text.split("\n").forEach((line, i) => {
    for (const [name, re] of Object.entries(PATTERNS)) if (re.test(line)) { hits++; console.error(`${f}:${i + 1}: ${name}`); }
  });
}
console.log(`secret scan: ${files.length} file(s), ${hits} finding(s)`);
process.exit(hits ? 1 : 0);
