/**
 * Child processes are always started WITHOUT a shell, with an explicit argument vector. Nothing from configuration or the environment is ever
 * interpolated into a command line.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./constants.ts";

export interface CommandResult {
  readonly command: string;
  readonly args: readonly string[];
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly error: string | null;
}

export class CommandError extends Error {
  override readonly name = "CommandError";
  constructor(readonly result: CommandResult) {
    super(`${result.command} ${result.args.join(" ")} failed: ${result.error ?? (result.signal ? `signal ${result.signal}` : `exit ${String(result.code)}`)}`);
  }
}

/** Node's typings say spawnSync output is a string, but it is null when the process could not be spawned at all (ENOENT, EACCES). */
const text = (v: unknown): string => (typeof v === "string" ? v : "");

export interface RunOptions { readonly cwd?: string; readonly env?: NodeJS.ProcessEnv; readonly inherit?: boolean; readonly timeoutMs?: number }

export function run(command: string, args: readonly string[], opts: RunOptions = {}): CommandResult {
  if (command === "" || [command, ...args].some((a) => a.includes("\0"))) throw new Error("refusing an empty command or an argument containing NUL");
  const r = spawnSync(command, [...args], {
    shell: false, cwd: opts.cwd ?? ROOT, env: opts.env ?? process.env, encoding: "utf8", timeout: opts.timeoutMs ?? 600_000,
    stdio: opts.inherit === true ? ["ignore", "inherit", "inherit"] : ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024,
  });
  return { command, args, code: r.status, signal: r.signal, stdout: text(r.stdout), stderr: text(r.stderr), error: r.error ? r.error.message : null };
}

/** Like run(), but any failure (spawn error, signal, non-zero exit) throws a CommandError carrying the full result. */
export function runChecked(command: string, args: readonly string[], opts: RunOptions = {}): CommandResult {
  const r = run(command, args, opts);
  if (r.error !== null || r.signal !== null || r.code !== 0) throw new CommandError(r);
  return r;
}

/** The pinned Firebase CLI from this repository's lockfile, or FIREBASE_CLI (a path to an executable; never parsed by a shell). */
export function firebaseCli(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.FIREBASE_CLI;
  if (override !== undefined && override !== "") return override;
  const local = join(ROOT, "node_modules", ".bin", "firebase");
  if (!existsSync(local)) throw new Error("Firebase CLI not installed: run `npm ci` (firebase-tools is pinned in package-lock.json)");
  return local;
}
