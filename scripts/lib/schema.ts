/**
 * Typed models + runtime parsers for every external JSON this repository reads: firebase.json, .firebaserc, firestore.indexes.json,
 * config-lock.json and the Firestore Admin API index listing. Each parser takes `unknown` and either returns a typed value or throws a
 * ValidationError listing every problem found.
 */
import { MANAGED_FILES, type ManagedFile } from "./constants.ts";
import { isRecord, isString, unknownKeys, ValidationError, type JsonRecord } from "./json.ts";

export type Order = "ASCENDING" | "DESCENDING";
export type QueryScope = "COLLECTION" | "COLLECTION_GROUP";
export type IndexField = { readonly fieldPath: string; readonly order: Order } | { readonly fieldPath: string; readonly arrayConfig: "CONTAINS" };
export interface CompositeIndex { readonly collectionGroup: string; readonly queryScope: QueryScope; readonly fields: readonly IndexField[]; readonly density?: string }
export type SingleFieldIndex = ({ readonly order: Order } | { readonly arrayConfig: "CONTAINS" }) & { readonly queryScope: QueryScope };
export interface FieldOverride { readonly collectionGroup: string; readonly fieldPath: string; readonly indexes: readonly SingleFieldIndex[]; readonly ttl?: boolean }
export interface IndexManifest { readonly indexes: readonly CompositeIndex[]; readonly fieldOverrides: readonly FieldOverride[] }
export interface FirebaseJson { readonly firestore: { readonly database: string; readonly rules: string; readonly indexes: string }; readonly hasHosting: boolean; readonly topLevelKeys: readonly string[] }
export interface Firebaserc { readonly projects: Readonly<Record<string, string>> }
export interface ConfigLock { readonly source: string; readonly firebase_project: string; readonly database: string; readonly files: Readonly<Record<ManagedFile, string>> }
export type IndexState = "CREATING" | "READY" | "NEEDS_REPAIR" | "STATE_UNSPECIFIED";
export interface LiveIndex extends CompositeIndex { readonly name: string; readonly state: IndexState }
export interface LiveIndexPage { readonly indexes: readonly LiveIndex[]; readonly nextPageToken: string | null }

const ORDERS: readonly string[] = ["ASCENDING", "DESCENDING"];
const SCOPES: readonly string[] = ["COLLECTION", "COLLECTION_GROUP"];
const STATES: readonly string[] = ["CREATING", "READY", "NEEDS_REPAIR", "STATE_UNSPECIFIED"];
const isOrder = (v: unknown): v is Order => isString(v) && ORDERS.includes(v);
const isScope = (v: unknown): v is QueryScope => isString(v) && SCOPES.includes(v);
const isState = (v: unknown): v is IndexState => isString(v) && STATES.includes(v);
const SHA256 = /^[0-9a-f]{64}$/;
/** Firebase project ids: 6-30 chars, lowercase letters, digits and hyphens, starting with a letter, not ending with a hyphen. */
export const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

function fail(source: string, problems: string[]): never {
  throw new ValidationError(source, problems);
}

function parseField(v: unknown, where: string, out: string[]): IndexField | null {
  if (!isRecord(v) || !isString(v.fieldPath) || v.fieldPath === "") { out.push(`${where}: field needs a non-empty fieldPath`); return null; }
  const extra = unknownKeys(v, ["fieldPath", "order", "arrayConfig"]);
  if (extra.length) out.push(`${where}: unknown keys ${extra.join(", ")}`);
  if (isOrder(v.order) && v.arrayConfig === undefined) return { fieldPath: v.fieldPath, order: v.order };
  if (v.arrayConfig === "CONTAINS" && v.order === undefined) return { fieldPath: v.fieldPath, arrayConfig: "CONTAINS" };
  out.push(`${where}: field ${v.fieldPath} needs exactly one of order (ASCENDING|DESCENDING) or arrayConfig (CONTAINS)`);
  return null;
}

function parseComposite(v: unknown, where: string, out: string[], allowExtra: readonly string[] = []): CompositeIndex | null {
  if (!isRecord(v)) { out.push(`${where}: not an object`); return null; }
  const extra = unknownKeys(v, ["collectionGroup", "queryScope", "fields", "density", ...allowExtra]);
  if (extra.length) out.push(`${where}: unknown keys ${extra.join(", ")}`);
  if (!isString(v.collectionGroup) || v.collectionGroup === "") out.push(`${where}: collectionGroup is required`);
  if (!isScope(v.queryScope)) out.push(`${where}: queryScope must be COLLECTION or COLLECTION_GROUP`);
  if (!Array.isArray(v.fields) || v.fields.length < 2) out.push(`${where}: a composite index needs at least 2 fields`);
  const fields = Array.isArray(v.fields) ? v.fields.map((f, i) => parseField(f, `${where}.fields[${i}]`, out)) : [];
  if (!isString(v.collectionGroup) || !isScope(v.queryScope) || fields.some((f) => f === null) || fields.length < 2) return null;
  const idx: CompositeIndex = { collectionGroup: v.collectionGroup, queryScope: v.queryScope, fields: fields.filter((f): f is IndexField => f !== null) };
  return isString(v.density) ? { ...idx, density: v.density } : idx;
}

export function parseIndexManifest(v: unknown, source = "firestore.indexes.json"): IndexManifest {
  const out: string[] = [];
  if (!isRecord(v)) fail(source, ["must be an object with indexes and fieldOverrides"]);
  const extra = unknownKeys(v, ["indexes", "fieldOverrides"]);
  if (extra.length) out.push(`unknown top-level keys ${extra.join(", ")}`);
  if (!Array.isArray(v.indexes)) out.push("indexes must be an array");
  const indexes = Array.isArray(v.indexes) ? v.indexes.map((x, i) => parseComposite(x, `indexes[${i}]`, out)) : [];
  const fo = v.fieldOverrides ?? [];
  if (!Array.isArray(fo)) out.push("fieldOverrides must be an array");
  const fieldOverrides: FieldOverride[] = [];
  (Array.isArray(fo) ? fo : []).forEach((o: unknown, i) => {
    const where = `fieldOverrides[${i}]`;
    if (!isRecord(o) || !isString(o.collectionGroup) || !isString(o.fieldPath) || !Array.isArray(o.indexes)) {
      out.push(`${where}: needs collectionGroup, fieldPath and an indexes array`);
      return;
    }
    const sf: SingleFieldIndex[] = [];
    o.indexes.forEach((s: unknown, j) => {
      if (isRecord(s) && isScope(s.queryScope) && isOrder(s.order) && s.arrayConfig === undefined) sf.push({ queryScope: s.queryScope, order: s.order });
      else if (isRecord(s) && isScope(s.queryScope) && s.arrayConfig === "CONTAINS" && s.order === undefined) sf.push({ queryScope: s.queryScope, arrayConfig: "CONTAINS" });
      else out.push(`${where}.indexes[${j}]: needs queryScope and exactly one of order or arrayConfig`);
    });
    fieldOverrides.push(typeof o.ttl === "boolean" ? { collectionGroup: o.collectionGroup, fieldPath: o.fieldPath, indexes: sf, ttl: o.ttl }
      : { collectionGroup: o.collectionGroup, fieldPath: o.fieldPath, indexes: sf });
  });
  if (out.length) fail(source, out);
  return { indexes: indexes.filter((x): x is CompositeIndex => x !== null), fieldOverrides };
}

export function parseFirebaseJson(v: unknown, source = "firebase.json"): FirebaseJson {
  if (!isRecord(v)) fail(source, ["must be an object"]);
  const fs = v.firestore;
  if (!isRecord(fs) || !isString(fs.database) || !isString(fs.rules) || !isString(fs.indexes)) fail(source, ["firestore.{database,rules,indexes} must all be strings"]);
  return { firestore: { database: fs.database, rules: fs.rules, indexes: fs.indexes }, hasHosting: "hosting" in v, topLevelKeys: Object.keys(v) };
}

export function parseFirebaserc(v: unknown, source = ".firebaserc"): Firebaserc {
  if (!isRecord(v) || !isRecord(v.projects)) fail(source, ["must contain a projects object"]);
  const projects: Record<string, string> = {};
  const out: string[] = [];
  for (const [alias, id] of Object.entries(v.projects)) {
    if (isString(id) && PROJECT_ID.test(id)) projects[alias] = id;
    else out.push(`alias ${alias}: ${JSON.stringify(id)} is not a valid Firebase project id`);
  }
  if (out.length) fail(source, out);
  return { projects };
}

export function parseConfigLock(v: unknown, source = "config-lock.json"): ConfigLock {
  if (!isRecord(v)) fail(source, ["must be an object"]);
  const out: string[] = [];
  const extra = unknownKeys(v, ["source", "firebase_project", "database", "files"]);
  if (extra.length) out.push(`unknown keys ${extra.join(", ")}`);
  if (!isString(v.source)) out.push("source must be a string");
  if (!isString(v.firebase_project) || !PROJECT_ID.test(v.firebase_project)) out.push("firebase_project must be a valid project id");
  if (!isString(v.database)) out.push("database must be a string");
  const files: JsonRecord = isRecord(v.files) ? v.files : {};
  if (!isRecord(v.files)) out.push("files must be an object");
  for (const f of MANAGED_FILES) if (!isString(files[f]) || !SHA256.test(files[f])) out.push(`files.${f} must be a lowercase sha256`);
  const extraFiles = unknownKeys(files, MANAGED_FILES);
  if (extraFiles.length) out.push(`files has unmanaged entries ${extraFiles.join(", ")}`);
  if (out.length || !isString(v.source) || !isString(v.firebase_project) || !isString(v.database)) fail(source, out);
  const hashes = Object.fromEntries(MANAGED_FILES.map((f) => [f, String(files[f])])) as Record<ManagedFile, string>;
  return { source: v.source, firebase_project: v.firebase_project, database: v.database, files: hashes };
}

/** One page of GET projects/{p}/databases/{d}/collectionGroups/-/indexes (Firestore Admin API v1). */
export function parseLiveIndexPage(v: unknown, source = "Firestore Admin API index listing"): LiveIndexPage {
  if (!isRecord(v)) fail(source, ["response is not an object"]);
  const out: string[] = [];
  const raw = v.indexes ?? [];
  if (!Array.isArray(raw)) fail(source, ["indexes is not an array"]);
  const indexes: LiveIndex[] = [];
  raw.forEach((x: unknown, i) => {
    if (!isRecord(x) || !isString(x.name)) { out.push(`indexes[${i}]: missing name`); return; }
    const m = /\/collectionGroups\/([^/]+)\/indexes\//.exec(x.name);
    if (!m || m[1] === undefined) { out.push(`indexes[${i}]: unexpected name format`); return; }
    if (!isState(x.state)) { out.push(`indexes[${i}]: unknown state ${JSON.stringify(x.state)}`); return; }
    // the API appends the implicit __name__ field; it is not part of a manifest definition
    const fields = Array.isArray(x.fields) ? x.fields.filter((f: unknown) => !(isRecord(f) && f.fieldPath === "__name__")) : x.fields;
    const c = parseComposite({ collectionGroup: m[1], queryScope: x.queryScope, fields, ...(isString(x.density) ? { density: x.density } : {}) }, `indexes[${i}]`, out);
    if (c) indexes.push({ ...c, name: x.name, state: x.state });
  });
  if (out.length) fail(source, out);
  return { indexes, nextPageToken: isString(v.nextPageToken) && v.nextPageToken !== "" ? v.nextPageToken : null };
}

/** Canonical identity of an index definition (scope, collection, ordered fields); density is not part of query coverage. */
export function indexKey(i: CompositeIndex): string {
  return JSON.stringify([i.collectionGroup, i.queryScope, i.fields.map((f) => ("order" in f ? [f.fieldPath, f.order] : [f.fieldPath, f.arrayConfig]))]);
}
