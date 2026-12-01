/** Tiny, strict argument parsing for the scripts (no dependency): unknown flags are an error, never silently ignored. */
export interface Parsed { readonly flags: ReadonlySet<string>; readonly values: ReadonlyMap<string, string> }

export function parseArgs(argv: readonly string[], spec: { readonly flags?: readonly string[]; readonly values?: readonly string[] }): Parsed {
  const flags = new Set<string>(), values = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (spec.flags?.includes(a)) flags.add(a);
    else if (spec.values?.includes(a)) {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
      values.set(a, v);
      i++;
    } else throw new Error(`unknown argument ${JSON.stringify(a)}; allowed: ${[...(spec.flags ?? []), ...(spec.values ?? [])].join(" ")}`);
  }
  return { flags, values };
}

/** Runs a script body, printing a one-line error (never a token-bearing object) and setting the exit code. */
export async function main(body: () => Promise<number> | number): Promise<void> {
  try {
    process.exitCode = await body();
  } catch (e) {
    console.error(`error: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 2;
  }
}
