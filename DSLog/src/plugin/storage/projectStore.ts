import {
  STORAGE_CHUNK_SIZE_PLUGIN_DATA,
  STORAGE_SCHEMA_VERSION,
} from "@shared/constants/storage";
import type { Baseline, Project, Settings } from "@shared/types/project";
import { createEmptyProject, DEFAULT_SETTINGS } from "@shared/types/project";
import type { ChangeSet } from "@shared/types/change";
import type { DesignSystemSnapshot } from "@shared/types/project";
import type { TrackedEntity } from "@shared/types/entity";
import type { InstanceIndex } from "@shared/types/instance";
import { migrateProject } from "@shared/schemas/validate";
import { clientStorageAdapter } from "./clientStorageAdapter";
import { pluginDataAdapter } from "./pluginDataAdapter";
import type { KVStore } from "./kvStore";
import { deleteChunked, readChunked, readChunkedRaw, writeChunkedSerialized } from "./chunking";

/**
 * Layout (see docs/storage-schema.md):
 *
 *   plugin data     dslog:meta              baselines (without snapshots), releases, tracked entities, settings
 *                   dslog:manifest          which parts exist
 *                   dslog:snap:<baselineId> one baseline's snapshot            (immutable once created)
 *                   dslog:cs:<changeSetId>  one change set                      (edited by review actions)
 *                   dslog:instances         the impact index, if built
 *
 * Each part is its own chunked blob, so a review action rewrites one change set instead of the whole project.
 * Everything is stored in the document, so a project belongs to its file and everyone who opens that file sees it.
 * Earlier versions kept `dslog:meta` in clientStorage (one copy per person, shared by all their files). That copy is
 * only read now, to move its records into the file they came from.
 *
 * The original single `dslog:heavy` blob is still read, and removed after the first save in the new layout.
 */
const META_PREFIX = "dslog:meta";
const MANIFEST_PREFIX = "dslog:manifest";
const INSTANCES_PREFIX = "dslog:instances";
const LEGACY_HEAVY_PREFIX = "dslog:heavy";
const snapshotPrefix = (baselineId: string) => `dslog:snap:${baselineId}`;
const changeSetPrefix = (changeSetId: string) => `dslog:cs:${changeSetId}`;
const PART_INDEX_PATTERN = /^dslog:(snap|cs):(.+):index$/;

type BaselineWithoutSnapshot = Omit<Baseline, "snapshot">;

interface StoredMeta {
  schemaVersion: number;
  currentBaselineId?: string;
  baselines: BaselineWithoutSnapshot[];
  releases: Project["releases"];
  trackedEntities: TrackedEntity[];
  settings: Settings;
}

interface Manifest {
  layout: 2;
  snapshots: string[];
  changeSets: string[];
  instanceIndex: boolean;
}

interface LegacyHeavyData {
  snapshots: Record<string, DesignSystemSnapshot>;
  changeSets: ChangeSet[];
  instanceIndex?: InstanceIndex;
}

function isStoredMeta(value: unknown): value is StoredMeta {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.schemaVersion === "number" &&
    Array.isArray(v.baselines) &&
    Array.isArray(v.releases) &&
    typeof v.settings === "object" &&
    v.settings !== null
  );
}

function isManifest(value: unknown): value is Manifest {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.layout === 2 && Array.isArray(v.snapshots) && Array.isArray(v.changeSets);
}

function isLegacyHeavy(value: unknown): value is LegacyHeavyData {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.snapshots === "object" && v.snapshots !== null && Array.isArray(v.changeSets);
}

/**
 * Baselines whose stored snapshot could not be read on load. They are shown as empty, but that empty copy is a
 * stand-in, not the truth: it must never be written back over whatever is still in storage, and nothing may be
 * diffed against it (every component would look newly "Added").
 */
const unreadableSnapshots = new Set<string>();

export function hasUnreadableSnapshot(baselineId: string): boolean {
  return unreadableSnapshots.has(baselineId);
}

const EMPTY_SNAPSHOT: DesignSystemSnapshot = { components: [], tokens: [], collections: [] };

/**
 * Stored data that no record on hand describes, e.g. another person's baseline saved by an earlier version, whose
 * records are still only on their machine. It is left out of the project but must survive every save. A value is
 * only held for data from the original single-blob layout, which has to be rewritten as its own part.
 */
const preserved = {
  snapshots: new Map<string, DesignSystemSnapshot | undefined>(),
  changeSets: new Map<string, ChangeSet | undefined>(),
};

let unsharedRecords = false;

/** True when the last load recovered records from clientStorage that the file doesn't have yet. */
export function hasUnsharedRecords(): boolean {
  return unsharedRecords;
}

// ---------------------------------------------------------------------------------------------------------
// What was last written, so a save can skip parts that have not changed.
// ---------------------------------------------------------------------------------------------------------

/**
 * `index` is the exact index record written for the part; before trusting this entry the store's current index
 * must still equal it, so a store that was wiped or changed underneath us is rewritten, not assumed intact.
 * Snapshots are immutable, so they are recognised by object identity (`source`) and never re-serialised.
 * Everything else keeps its serialised text (`serialized`) to compare against, because change sets are edited
 * in place by several handlers and identity alone can't tell.
 */
interface PartRecord {
  index: string;
  serialized?: string;
  source?: object;
}

const records = new WeakMap<KVStore, Map<string, PartRecord>>();

function recordsFor(store: KVStore): Map<string, PartRecord> {
  let map = records.get(store);
  if (!map) {
    map = new Map();
    records.set(store, map);
  }
  return map;
}

async function stillStored(store: KVStore, prefix: string, record: PartRecord): Promise<boolean> {
  return (await store.get(`${prefix}:index`)) === record.index;
}

export interface SaveStats {
  partsWritten: number;
  partsChecked: number;
  bytesWritten: number;
  ms: number;
}

let saveLogger: ((stats: SaveStats) => void) | undefined;

/** Receives a summary after every save (the plugin entry point sends it to the console; tests leave it unset). */
export function setSaveLogger(logger: ((stats: SaveStats) => void) | undefined): void {
  saveLogger = logger;
}

async function savePart(
  store: KVStore,
  prefix: string,
  chunkSize: number,
  part: { source: object } | { serialize: () => string },
  stats: SaveStats,
): Promise<boolean> {
  stats.partsChecked++;
  const map = recordsFor(store);
  const record = map.get(prefix);

  if ("source" in part) {
    if (record && record.source === part.source && (await stillStored(store, prefix, record))) return false;
    const serialized = JSON.stringify(part.source);
    const index = await writeChunkedSerialized(store, prefix, serialized, chunkSize);
    map.set(prefix, { index, source: part.source });
    stats.partsWritten++;
    stats.bytesWritten += serialized.length;
    return true;
  }

  const serialized = part.serialize();
  if (record && record.serialized === serialized && (await stillStored(store, prefix, record))) return false;
  const index = await writeChunkedSerialized(store, prefix, serialized, chunkSize);
  map.set(prefix, { index, serialized });
  stats.partsWritten++;
  stats.bytesWritten += serialized.length;
  return true;
}

// ---------------------------------------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------------------------------------

async function loadParts(): Promise<{
  snapshots: Record<string, DesignSystemSnapshot>;
  changeSets: ChangeSet[];
  instanceIndex?: InstanceIndex;
  /** Every part the file holds, readable or not. */
  snapshotIds: string[];
  changeSetIds: string[];
  isLegacy: boolean;
}> {
  const map = recordsFor(pluginDataAdapter);
  const manifest = await readChunked<unknown>(pluginDataAdapter, MANIFEST_PREFIX);

  if (!isManifest(manifest)) {
    // Original layout: everything in one blob (or nothing stored yet).
    const legacy = await readChunked<unknown>(pluginDataAdapter, LEGACY_HEAVY_PREFIX);
    const data = isLegacyHeavy(legacy) ? legacy : { snapshots: {}, changeSets: [] };
    return {
      ...data,
      snapshotIds: Object.keys(data.snapshots),
      changeSetIds: data.changeSets.map((cs) => cs.id),
      isLegacy: true,
    };
  }

  const snapshots: Record<string, DesignSystemSnapshot> = {};
  unreadableSnapshots.clear();
  for (const id of manifest.snapshots) {
    const prefix = snapshotPrefix(id);
    const raw = await readChunkedRaw(pluginDataAdapter, prefix);
    if (raw === undefined) {
      // A missing snapshot degrades to "empty", never to losing the baseline — and is flagged, not trusted.
      unreadableSnapshots.add(id);
      console.warn(`[DSLog] snapshot for baseline ${id} could not be read; it will not be overwritten or compared.`);
      continue;
    }
    try {
      const snapshot = JSON.parse(raw) as DesignSystemSnapshot;
      snapshots[id] = snapshot;
      const index = await pluginDataAdapter.get(`${prefix}:index`);
      if (index !== undefined) map.set(prefix, { index, source: snapshot });
    } catch {
      unreadableSnapshots.add(id);
      console.warn(`[DSLog] snapshot for baseline ${id} is unparseable; it will not be overwritten or compared.`);
    }
  }

  const changeSets: ChangeSet[] = [];
  for (const id of manifest.changeSets) {
    const prefix = changeSetPrefix(id);
    const raw = await readChunkedRaw(pluginDataAdapter, prefix);
    if (raw === undefined) continue;
    try {
      changeSets.push(JSON.parse(raw) as ChangeSet);
      const index = await pluginDataAdapter.get(`${prefix}:index`);
      if (index !== undefined) map.set(prefix, { index, serialized: raw });
    } catch {
      // unreadable: that change set is dropped, the rest of the project still loads
    }
  }

  const instanceIndex = manifest.instanceIndex ? await readChunked<InstanceIndex>(pluginDataAdapter, INSTANCES_PREFIX) : undefined;
  return {
    snapshots,
    changeSets,
    instanceIndex,
    snapshotIds: manifest.snapshots,
    changeSetIds: manifest.changeSets,
    isLegacy: false,
  };
}

/**
 * The file's own records, plus any from this person's old clientStorage copy whose snapshot is in this file.
 * Matching on the snapshot is what keeps one file's records out of another.
 */
function mergeRecords(
  inFile: StoredMeta | undefined,
  local: StoredMeta | undefined,
  snapshotIds: string[],
): { meta: StoredMeta | undefined; recovered: boolean } {
  const known = new Set(inFile?.baselines.map((b) => b.id));
  const stored = new Set(snapshotIds);
  const found = local?.baselines.filter((b) => stored.has(b.id) && !known.has(b.id)) ?? [];
  if (!local || found.length === 0) return { meta: inFile, recovered: false };

  const foundIds = new Set(found.map((b) => b.id));
  const entityIds = new Set(inFile?.trackedEntities?.map((e) => e.id));
  return {
    recovered: true,
    meta: {
      schemaVersion: inFile?.schemaVersion ?? local.schemaVersion,
      currentBaselineId: inFile?.currentBaselineId ?? local.currentBaselineId,
      baselines: [...found, ...(inFile?.baselines ?? [])],
      releases: [...local.releases.filter((r) => foundIds.has(r.baselineId)), ...(inFile?.releases ?? [])],
      trackedEntities: [
        ...(inFile?.trackedEntities ?? []),
        ...(local.trackedEntities ?? []).filter((e) => !entityIds.has(e.id)),
      ],
      settings: inFile?.settings ?? local.settings,
    },
  };
}

export async function loadProject(): Promise<Project> {
  const heavy = await loadParts();
  const inFile = await readChunked<unknown>(pluginDataAdapter, META_PREFIX);
  const local = await readChunked<unknown>(clientStorageAdapter, META_PREFIX);
  const { meta: metaRaw, recovered } = mergeRecords(
    isStoredMeta(inFile) ? inFile : undefined,
    isStoredMeta(local) ? local : undefined,
    heavy.snapshotIds,
  );
  unsharedRecords = recovered;

  const baselineIds = new Set(metaRaw?.baselines.map((b) => b.id));
  const changeSets = heavy.changeSets.filter((cs) => baselineIds.has(cs.baselineId));
  const used = new Set(changeSets.map((cs) => cs.id));

  preserved.snapshots.clear();
  preserved.changeSets.clear();
  for (const id of heavy.snapshotIds) {
    if (!baselineIds.has(id)) preserved.snapshots.set(id, heavy.isLegacy ? heavy.snapshots[id] : undefined);
  }
  for (const id of heavy.changeSetIds) {
    if (used.has(id)) continue;
    const changeSet = heavy.changeSets.find((cs) => cs.id === id);
    // One that belongs to a known baseline but can't be read is dropped, as before.
    if (changeSet ? !baselineIds.has(changeSet.baselineId) : baselineIds.size === 0) {
      preserved.changeSets.set(id, heavy.isLegacy ? changeSet : undefined);
    }
  }

  if (!metaRaw) return createEmptyProject(STORAGE_SCHEMA_VERSION);

  const baselines: Baseline[] = metaRaw.baselines.map((b) => ({
    ...b,
    snapshot: heavy.snapshots[b.id] ?? EMPTY_SNAPSHOT,
  }));

  // Route every load through migrateProject: it's a no-op on already-current
  // data (confirmed by schemaValidation.test.ts) and backfills/repairs older
  // schema shapes (e.g. v1's `reviewed: boolean` -> v2's `reviewState`,
  // missing `trackedEntities`) so a project created under an older
  // schemaVersion keeps working after this upgrade.
  return migrateProject({
    schemaVersion: STORAGE_SCHEMA_VERSION,
    currentBaselineId: metaRaw.currentBaselineId,
    baselines,
    releases: metaRaw.releases ?? [],
    changeSets,
    trackedEntities: metaRaw.trackedEntities ?? [],
    instanceIndex: heavy.instanceIndex,
    settings: { ...DEFAULT_SETTINGS, ...metaRaw.settings },
  });
}

// ---------------------------------------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------------------------------------

let saveTail: Promise<void> = Promise.resolve();

/**
 * Saves are serialised: the parts below must be written in a fixed order (see writeProject), and two overlapping
 * saves would interleave those writes. Each save serialises the project when it actually runs, so a queued save
 * always stores the newest state.
 */
export function saveProject(project: Project): Promise<void> {
  const run = saveTail.catch(() => undefined).then(() => writeProject(project));
  saveTail = run.catch(() => undefined);
  return run;
}

async function removeUnlistedParts(manifest: Manifest, hadInstances: boolean): Promise<void> {
  const keep = new Set<string>([
    ...manifest.snapshots.map(snapshotPrefix),
    ...manifest.changeSets.map(changeSetPrefix),
  ]);
  const map = recordsFor(pluginDataAdapter);
  const stale = new Set<string>();

  for (const prefix of map.keys()) {
    if ((prefix.startsWith("dslog:snap:") || prefix.startsWith("dslog:cs:")) && !keep.has(prefix)) stale.add(prefix);
  }
  // Also sweep anything an earlier crashed save or session left behind.
  for (const key of await pluginDataAdapter.keys()) {
    const match = PART_INDEX_PATTERN.exec(key);
    if (match) {
      const prefix = key.slice(0, -":index".length);
      if (!keep.has(prefix)) stale.add(prefix);
    }
  }
  if (!manifest.instanceIndex && hadInstances) stale.add(INSTANCES_PREFIX);

  for (const prefix of stale) {
    await deleteChunked(pluginDataAdapter, prefix);
    map.delete(prefix);
  }
}

/**
 * Order matters, and every step is safe to stop after:
 *   1. snapshots, change sets, impact index — new or changed parts only
 *   2. the manifest — the commit point for plugin data; it only ever names parts that already exist
 *   3. meta — before any clean-up, so a failure here leaves older meta pointing at newer, superset data
 *   4. clean-up of parts the manifest no longer lists, and of the legacy blob
 * A failure part-way leaves the previous project readable, and nothing is recorded as written until it is.
 */
async function writeProject(project: Project): Promise<void> {
  const started = Date.now();
  const stats: SaveStats = { partsWritten: 0, partsChecked: 0, bytesWritten: 0, ms: 0 };

  for (const baseline of project.baselines) {
    if (unreadableSnapshots.has(baseline.id)) continue; // keep whatever is stored; see unreadableSnapshots
    await savePart(pluginDataAdapter, snapshotPrefix(baseline.id), STORAGE_CHUNK_SIZE_PLUGIN_DATA, { source: baseline.snapshot }, stats);
  }
  for (const changeSet of project.changeSets) {
    await savePart(
      pluginDataAdapter,
      changeSetPrefix(changeSet.id),
      STORAGE_CHUNK_SIZE_PLUGIN_DATA,
      { serialize: () => JSON.stringify(changeSet) },
      stats,
    );
  }
  // Data from the original layout that isn't ours to show still has to move into parts, or it would be lost
  // along with the old blob.
  for (const [id, source] of preserved.snapshots) {
    if (source) await savePart(pluginDataAdapter, snapshotPrefix(id), STORAGE_CHUNK_SIZE_PLUGIN_DATA, { source }, stats);
  }
  for (const [id, source] of preserved.changeSets) {
    if (source) await savePart(pluginDataAdapter, changeSetPrefix(id), STORAGE_CHUNK_SIZE_PLUGIN_DATA, { source }, stats);
  }
  const hadInstances = recordsFor(pluginDataAdapter).has(INSTANCES_PREFIX);
  if (project.instanceIndex) {
    const instanceIndex = project.instanceIndex;
    await savePart(pluginDataAdapter, INSTANCES_PREFIX, STORAGE_CHUNK_SIZE_PLUGIN_DATA, { serialize: () => JSON.stringify(instanceIndex) }, stats);
  }

  const manifest: Manifest = {
    layout: 2,
    snapshots: [...project.baselines.map((b) => b.id), ...preserved.snapshots.keys()],
    changeSets: [...project.changeSets.map((cs) => cs.id), ...preserved.changeSets.keys()],
    instanceIndex: project.instanceIndex !== undefined,
  };
  const manifestChanged = await savePart(
    pluginDataAdapter,
    MANIFEST_PREFIX,
    STORAGE_CHUNK_SIZE_PLUGIN_DATA,
    { serialize: () => JSON.stringify(manifest) },
    stats,
  );

  const meta: StoredMeta = {
    schemaVersion: project.schemaVersion,
    currentBaselineId: project.currentBaselineId,
    baselines: project.baselines.map(({ snapshot: _snapshot, ...rest }) => rest),
    releases: project.releases,
    trackedEntities: project.trackedEntities,
    settings: project.settings,
  };
  await savePart(pluginDataAdapter, META_PREFIX, STORAGE_CHUNK_SIZE_PLUGIN_DATA, { serialize: () => JSON.stringify(meta) }, stats);
  unsharedRecords = false;

  if (manifestChanged) {
    try {
      await removeUnlistedParts(manifest, hadInstances);
      if ((await pluginDataAdapter.get(`${LEGACY_HEAVY_PREFIX}:index`)) !== undefined) {
        await deleteChunked(pluginDataAdapter, LEGACY_HEAVY_PREFIX);
      }
    } catch {
      // The project is already safely saved; leftovers are swept by the next save that changes the manifest.
    }
  }

  stats.ms = Date.now() - started;
  // Diagnostics only: the project is already saved, so a failing logger must not fail the save.
  try {
    saveLogger?.(stats);
  } catch {
    // ignore
  }
}
