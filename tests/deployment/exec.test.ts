// Child processes: no shell, explicit argv, typed results, non-zero exits surfaced.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CommandError, run, runChecked } from "../../scripts/lib/exec.ts";

const node = process.execPath;

test("a non-zero exit is reported in the result and thrown by runChecked", () => {
  const r = run(node, ["-e", "process.stderr.write('boom'); process.exit(3)"]);
  assert.equal(r.code, 3);
  assert.equal(r.stderr, "boom");
  assert.throws(() => runChecked(node, ["-e", "process.exit(3)"]), (e: unknown) => e instanceof CommandError && e.result.code === 3);
});

test("a missing executable is an error result, not an exception from run()", () => {
  const r = run("/nonexistent/definitely-not-a-binary", []);
  assert.notEqual(r.error, null);
  assert.throws(() => runChecked("/nonexistent/definitely-not-a-binary", []), CommandError);
});

test("arguments are passed verbatim: shell syntax is never interpreted", () => {
  const tricky = "$(echo pwned); `id` && rm -rf / | cat > x";
  assert.equal(runChecked(node, ["-e", "process.stdout.write(process.argv[1] ?? '')", tricky]).stdout, tricky);
});

test("NUL bytes in arguments are refused", () => {
  assert.throws(() => run(node, ["-e", "1", "a\0b"]), /NUL/);
});
