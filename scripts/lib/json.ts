/** Boundary helpers: external JSON is `unknown` until a parser in schema.ts has narrowed it. */
import { readFileSync } from "node:fs";

export class ValidationError extends Error {
  override readonly name = "ValidationError";
  constructor(readonly source: string, readonly problems: readonly string[]) {
    super(`${source}: ${problems.join("; ")}`);
  }
}

export type JsonRecord = Record<string, unknown>;
export const isRecord = (v: unknown): v is JsonRecord => typeof v === "object" && v !== null && !Array.isArray(v);
export const isString = (v: unknown): v is string => typeof v === "string";

export function parseJsonText(text: string, source: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (e) {
    throw new ValidationError(source, [`malformed JSON (${e instanceof Error ? e.message : String(e)})`]);
  }
}

export function readJsonFile(path: string): unknown {
  return parseJsonText(readFileSync(path, "utf8"), path);
}

/** Keys of `obj` that are not in `allowed`. */
export function unknownKeys(obj: JsonRecord, allowed: readonly string[]): string[] {
  return Object.keys(obj).filter((k) => !allowed.includes(k));
}
