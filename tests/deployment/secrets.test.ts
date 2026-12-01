// Secret scanner regression tests. Every credential below is SYNTHETIC and assembled at runtime from fragments, so no file in this
// repository contains a string the scanner (or any other scanner) would flag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runChecked } from "../../scripts/lib/exec.ts";
import { scanRepository, scanText, SECRET_PATTERNS } from "../../scripts/lib/secrets.ts";

const j = (...parts: string[]): string => parts.join("");
const fill = (n: number, c = "A"): string => c.repeat(n);
const SYNTHETIC: Record<string, string> = {
  enigma_runtime_key: j("efb1", ".", "eyJrIjoiZmFrZSJ9", fill(20, "x")),
  private_key_block: j("-----BEGIN ", "PRIVATE KEY-----"),
  service_account_json: j('{"type": "service', '_account"}'),
  google_refresh_token: j("AMf", "-v", fill(30, "b")),
  google_oauth_client_secret: j("GOC", "SPX-", fill(28, "c")),
  assigned_secret: j("CLIENT_", "SECRET=", fill(16, "d")),
  github_token: j("gh", "p_", fill(36, "e")),
  aws_access_key: j("AK", "IA", fill(16, "Q")),
  jwt: j("ey", "J", fill(12, "f"), ".", fill(12, "g"), ".", fill(12, "h")),
};

test("every pattern detects its synthetic credential, and findings never contain the value", () => {
  assert.deepEqual(Object.keys(SYNTHETIC).sort(), Object.keys(SECRET_PATTERNS).sort());
  for (const [name, value] of Object.entries(SYNTHETIC)) {
    const f = scanText("x.txt", `line one\nprefix ${value} suffix\n`);
    assert.ok(f.some((x) => x.pattern === name && x.line === 2), name);
    assert.ok(!JSON.stringify(f).includes(value), `${name} value leaked into the finding`);
  }
});

test("ordinary configuration is not flagged (public Firebase web config is not a secret)", () => {
  assert.deepEqual(scanText("firebase.json", '{"apiKey": "AIza-public-web-config", "projectId": "engima-60fb0"}\nrules_version = \'2\';'), []);
});

test("tracked, staged and history modes scan a real git repository", () => {
  const d = mkdtempSync(join(tmpdir(), "scan-"));
  const git = (...a: string[]): void => { runChecked("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", ...a], { cwd: d }); };
  git("init", "-q");
  writeFileSync(join(d, "clean.txt"), "nothing here\n");
  git("add", "clean.txt"); git("commit", "-q", "-m", "clean");
  assert.equal(scanRepository("tracked", d).findings.length, 0);
  writeFileSync(join(d, "leak.txt"), `token ${String(SYNTHETIC.github_token)}\n`);
  git("add", "leak.txt");
  assert.deepEqual(scanRepository("staged", d).findings.map((f) => [f.file, f.pattern]), [["leak.txt", "github_token"]]);
  git("commit", "-q", "-m", "leak"); git("rm", "-q", "leak.txt"); git("commit", "-q", "-m", "remove");
  assert.equal(scanRepository("tracked", d).findings.length, 0);                      // gone from the tree...
  assert.ok(scanRepository("history", d).findings.some((f) => f.file === "leak.txt"));  // ...but still in history
});
