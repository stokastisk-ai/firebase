/** Public surface of the repository tooling (replaces scripts/lib.mjs). Implementation lives in scripts/lib/. */
export { DATABASE, LOCK_SOURCE, MANAGED_FILES, PROJECT, ROOT, type ManagedFile } from "./lib/constants.ts";
export { fileHashes, sha256 } from "./lib/hash.ts";
export { manifestProblems, validate } from "./lib/validate.ts";
export { REQUIRED_INDEXES } from "./lib/required-indexes.ts";
export * from "./lib/schema.ts";
export { ValidationError } from "./lib/json.ts";
