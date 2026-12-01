/**
 * Credential-pattern scanner. Findings carry file, line and pattern NAME only: a matched value is never returned, logged or printed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./constants.ts";
import { runChecked } from "./exec.ts";

export const SECRET_PATTERNS: Readonly<Record<string, RegExp>> = {
  enigma_runtime_key: /efb1\.[A-Za-z0-9_-]{16,}/,
  private_key_block: /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/,
  service_account_json: /"type"\s*:\s*"service_account"/,
  google_refresh_token: /\b1\/\/[0-9A-Za-z_-]{30,}|\bAMf-v[A-Za-z0-9_-]{20,}/,
  google_oauth_client_secret: /GOCSPX-[A-Za-z0-9_-]{20,}/,
  assigned_secret: /\b[A-Z_]*(?:SECRET|PASSWORD|PRIVATE_KEY)[A-Z_]*\s*=\s*\S{12,}/,
  github_token: /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/,
  aws_access_key: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  jwt: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
};

export interface SecretFinding { readonly file: string; readonly line: number; readonly pattern: string; readonly commit?: string }
export interface SecretScanResult { readonly mode: ScanMode; readonly filesScanned: number; readonly findings: readonly SecretFinding[] }
export type ScanMode = "tracked" | "staged" | "history";

export function scanText(file: string, text: string): SecretFinding[] {
  const out: SecretFinding[] = [];
  text.split("\n").forEach((line, i) => {
    for (const [pattern, re] of Object.entries(SECRET_PATTERNS)) if (re.test(line)) out.push({ file, line: i + 1, pattern });
  });
  return out;
}

const lines = (s: string): string[] => s.split("\n").filter((x) => x !== "");

export function scanRepository(mode: ScanMode, cwd: string = ROOT): SecretScanResult {
  const findings: SecretFinding[] = [];
  if (mode === "history") {
    // every blob reachable from any ref, with the first path it was seen at
    const seen = new Set<string>();
    let files = 0;
    for (const row of lines(runChecked("git", ["rev-list", "--all", "--objects"], { cwd }).stdout)) {
      const [sha, ...rest] = row.split(" ");
      const path = rest.join(" ");
      if (sha === undefined || path === "" || seen.has(sha)) continue;
      seen.add(sha);
      if (runChecked("git", ["cat-file", "-t", sha], { cwd }).stdout.trim() !== "blob") continue;
      files++;
      findings.push(...scanText(path, runChecked("git", ["cat-file", "-p", sha], { cwd }).stdout).map((f) => ({ ...f, commit: sha.slice(0, 12) })));
    }
    return { mode, filesScanned: files, findings };
  }
  const list = lines(runChecked("git", mode === "staged" ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR"] : ["ls-files"], { cwd }).stdout);
  for (const f of list) {
    let text: string;
    try { text = readFileSync(join(cwd, f), "utf8"); } catch { continue; }          // deleted in the worktree / unreadable
    findings.push(...scanText(f, text));
  }
  return { mode, filesScanned: list.length, findings };
}
