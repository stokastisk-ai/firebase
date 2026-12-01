/**
 * READ-ONLY production inspection of engima-60fb0 / (default). Only HTTP GET is ever issued, to firestore.googleapis.com, for this one project
 * and database. Authentication: the owner's own Firebase CLI login (the same token file the CLI uses); the token is never printed or stored.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DATABASE, PROJECT } from "./constants.ts";
import { firebaseCli, runChecked } from "./exec.ts";
import { isRecord, isString, parseJsonText } from "./json.ts";
import { indexKey, parseLiveIndexPage, type IndexManifest, type LiveIndex } from "./schema.ts";

export interface HttpResponse { readonly status: number; text(): Promise<string> }
export type Fetcher = (url: string, init: { readonly method: "GET"; readonly headers: Readonly<Record<string, string>> }) => Promise<HttpResponse>;

export interface VerifyReport {
  readonly project: string;
  readonly database: string;
  readonly checkedAt: string;
  readonly manifestIndexes: number;
  readonly liveIndexes: number;
  readonly ready: readonly string[];
  readonly missingInProduction: readonly string[];
  readonly notReady: readonly { readonly index: string; readonly state: string }[];
  /** Deployed but absent from the manifest. Never deleted by this repository's tools; reconcile them INTO the manifest. */
  readonly extraInProduction: readonly string[];
  readonly ok: boolean;
}

export function indexesUrl(project: string = PROJECT, database: string = DATABASE, pageToken: string | null = null): string {
  if (project !== PROJECT || database !== DATABASE) throw new Error(`refusing to inspect ${project}/${database}: only ${PROJECT}/${DATABASE} is managed here`);
  const u = new URL(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${encodeURIComponent(DATABASE)}/collectionGroups/-/indexes`);
  if (pageToken !== null) u.searchParams.set("pageToken", pageToken);
  return u.toString();
}

/** All composite indexes of engima-60fb0/(default), following pagination (bounded). */
export async function listLiveIndexes(fetcher: Fetcher, token: string): Promise<LiveIndex[]> {
  const out: LiveIndex[] = [];
  let pageToken: string | null = null;
  for (let page = 0; page < 50; page++) {
    const r = await fetcher(indexesUrl(PROJECT, DATABASE, pageToken), { method: "GET", headers: { Authorization: `Bearer ${token}`, "x-goog-user-project": PROJECT } });
    const body = await r.text();
    if (r.status !== 200) {
      let reason = `HTTP ${r.status}`;
      try { const j = parseJsonText(body, "error"); if (isRecord(j) && isRecord(j.error) && isString(j.error.status)) reason += ` ${j.error.status}`; } catch { /* non-JSON error body */ }
      throw new Error(`Firestore Admin API index listing failed: ${reason}`);
    }
    const parsed = parseLiveIndexPage(parseJsonText(body, "Firestore Admin API index listing"));
    out.push(...parsed.indexes);
    pageToken = parsed.nextPageToken;
    if (pageToken === null) return out;
  }
  throw new Error("Firestore Admin API index listing did not terminate after 50 pages");
}

export function compareManifestToLive(manifest: IndexManifest, live: readonly LiveIndex[], now: Date = new Date()): VerifyReport {
  const liveByKey = new Map(live.map((l) => [indexKey(l), l]));
  const wanted = new Set(manifest.indexes.map(indexKey));
  const ready: string[] = [], missing: string[] = [], notReady: { index: string; state: string }[] = [];
  for (const k of wanted) {
    const l = liveByKey.get(k);
    if (l === undefined) missing.push(k);
    else if (l.state === "READY") ready.push(k);
    else notReady.push({ index: k, state: l.state });
  }
  const extra = [...liveByKey.keys()].filter((k) => !wanted.has(k));
  return { project: PROJECT, database: DATABASE, checkedAt: now.toISOString(), manifestIndexes: wanted.size, liveIndexes: live.length, ready,
    missingInProduction: missing, notReady, extraInProduction: extra, ok: missing.length === 0 && notReady.length === 0 };
}

/** The owner's access token from the Firebase CLI's own store; refreshed by a read-only CLI call when it is about to expire. */
export function ownerAccessToken(opts: { configstore?: string; refresh?: () => void; now?: () => number } = {}): string {
  const path = opts.configstore ?? join(homedir(), ".config", "configstore", "firebase-tools.json");
  const now = opts.now ?? Date.now;
  const read = (): { token: string; expiresAt: number } | null => {
    try {
      const j = parseJsonText(readFileSync(path, "utf8"), path);
      const t = isRecord(j) && isRecord(j.tokens) ? j.tokens : null;
      return t && isString(t.access_token) && typeof t.expires_at === "number" ? { token: t.access_token, expiresAt: t.expires_at } : null;
    } catch { return null; }
  };
  let t = read();
  if (t === null || t.expiresAt < now() + 300_000) {
    (opts.refresh ?? (() => { runChecked(firebaseCli(), ["projects:list", "--json"], { timeoutMs: 120_000 }); }))();
    t = read();
  }
  if (t === null || t.expiresAt < now() + 60_000) throw new Error("no valid owner login: run `npx firebase login` (interactive) first");
  return t.token;
}

export const nodeFetcher: Fetcher = async (url, init) => {
  const r = await fetch(url, { method: init.method, headers: init.headers });
  return { status: r.status, text: () => r.text() };
};
