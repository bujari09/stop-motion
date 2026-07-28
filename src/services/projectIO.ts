import JSZip from 'jszip';
import type { AssetMeta, Frame, Project, ProjectFile, RecentProject, TextLayer } from '@/types';
import {
  DEFAULT_BORDER,
  DEFAULT_EFFECT,
  DEFAULT_FILTERS,
  DEFAULT_SETTINGS,
  DEFAULT_SHADOW,
  DEFAULT_TRANSFORM,
  createProject,
  createTextLayer,
} from '@/utils/factories';
import {
  MAX_RECENT_PROJECTS,
  SCHEMA_VERSION,
  STORAGE_KEYS,
} from '@/utils/constants';
import { blobToDataUrl, dataUrlToBlob, extensionOf, mimeFromExtension } from '@/utils/file';
import { sanitizeFilename } from '@/utils/format';
import { assetStore } from './assetStore';

/**
 * Project persistence.
 *
 * Three shapes, one document:
 *   • `.smproj.json` — single self-contained file (assets base64-inlined)
 *   • `.zip`         — `project.json` + an `assets/` folder (smaller, browsable)
 *   • autosave       — project JSON in localStorage, binaries already in IndexedDB
 *
 * Everything that reads a project funnels through `normalizeProject`, so files
 * written by older versions (or hand-edited ones) can never crash the editor.
 */

/* -------------------------------------------------------------------------- */
/* Normalisation                                                              */
/* -------------------------------------------------------------------------- */

type Unknown = Record<string, unknown>;

function pick<T>(value: unknown, fallback: T): T {
  return value === undefined || value === null ? fallback : (value as T);
}

function normalizeFrame(raw: Unknown, index: number): Frame {
  const transform = pick<Unknown>(raw.transform, {});
  const filters = pick<Unknown>(raw.filters, {});
  const border = pick<Unknown>(raw.border, {});
  const shadow = pick<Unknown>(raw.shadow, {});
  const effect = pick<Unknown>(raw.effect, {});

  return {
    id: pick(raw.id, `frm_restored_${index}`),
    assetId: pick(raw.assetId, null),
    name: pick(raw.name, `Frame ${index + 1}`),
    durationMs: Math.max(1, Number(pick(raw.durationMs, 83))),
    transform: { ...DEFAULT_TRANSFORM, ...transform } as Frame['transform'],
    filters: { ...DEFAULT_FILTERS, ...filters } as Frame['filters'],
    border: { ...DEFAULT_BORDER, ...border } as Frame['border'],
    shadow: { ...DEFAULT_SHADOW, ...shadow } as Frame['shadow'],
    effect: { ...DEFAULT_EFFECT, ...effect } as Frame['effect'],
    blankColor: pick(raw.blankColor, '#000000'),
    note: pick(raw.note, ''),
    hidden: Boolean(pick(raw.hidden, false)),
  };
}

function normalizeText(raw: Unknown): TextLayer {
  return createTextLayer(raw as Partial<TextLayer>);
}

/** Fills in anything a file is missing so the editor always gets a valid doc. */
export function normalizeProject(raw: unknown): Project {
  const source = (raw ?? {}) as Unknown;
  const settings = pick<Unknown>(source.settings, {});
  const base = createProject(pick(source.name, 'Restored Project'));

  return {
    ...base,
    id: pick(source.id, base.id),
    name: pick(source.name, base.name),
    schemaVersion: SCHEMA_VERSION,
    createdAt: Number(pick(source.createdAt, base.createdAt)),
    updatedAt: Number(pick(source.updatedAt, Date.now())),
    settings: {
      ...DEFAULT_SETTINGS,
      ...settings,
      onionSkin: {
        ...DEFAULT_SETTINGS.onionSkin,
        ...pick<Unknown>((settings as Unknown).onionSkin, {}),
      },
      watermark: {
        ...DEFAULT_SETTINGS.watermark,
        ...pick<Unknown>((settings as Unknown).watermark, {}),
      },
    } as Project['settings'],
    frames: (pick<Unknown[]>(source.frames, [])).map((frame, index) =>
      normalizeFrame(frame as Unknown, index),
    ),
    texts: (pick<Unknown[]>(source.texts, [])).map((text) => normalizeText(text as Unknown)),
    audio: pick<Project['audio']>(source.audio, []),
  };
}

/* -------------------------------------------------------------------------- */
/* Serialisation                                                              */
/* -------------------------------------------------------------------------- */

/** Assets referenced by the project, in a stable order. */
function referencedAssets(project: Project): AssetMeta[] {
  const ids = new Set<string>();
  for (const frame of project.frames) if (frame.assetId) ids.add(frame.assetId);
  for (const track of project.audio) ids.add(track.assetId);
  if (project.settings.watermark.assetId) ids.add(project.settings.watermark.assetId);

  return [...ids]
    .map((id) => assetStore.getMeta(id))
    .filter((meta): meta is AssetMeta => Boolean(meta));
}

/** Builds a self-contained `.smproj` document (assets inlined as data URLs). */
export async function serializeProject(project: Project): Promise<ProjectFile> {
  const metas = referencedAssets(project);
  const assets: ProjectFile['assets'] = [];

  for (const meta of metas) {
    const record = assetStore.get(meta.id);
    if (!record) continue;
    assets.push({ ...meta, data: await blobToDataUrl(record.blob) });
  }

  return {
    kind: 'stop-motion-studio-project',
    schemaVersion: SCHEMA_VERSION,
    project: { ...project, updatedAt: Date.now() },
    assets,
  };
}

export async function projectToJsonBlob(project: Project): Promise<Blob> {
  const file = await serializeProject(project);
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

/** Builds a ZIP holding `project.json` plus an `assets/` folder. */
export async function projectToZipBlob(
  project: Project,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  const zip = new JSZip();
  const metas = referencedAssets(project);

  zip.file(
    'project.json',
    JSON.stringify(
      {
        kind: 'stop-motion-studio-project',
        schemaVersion: SCHEMA_VERSION,
        project: { ...project, updatedAt: Date.now() },
        assets: metas.map((meta) => ({ ...meta, file: assetFileName(meta) })),
      },
      null,
      2,
    ),
  );

  const folder = zip.folder('assets');
  metas.forEach((meta, index) => {
    const record = assetStore.get(meta.id);
    if (!record || !folder) return;
    folder.file(assetFileName(meta), record.blob);
    onProgress?.((index + 1) / Math.max(1, metas.length));
  });

  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}

function assetFileName(meta: AssetMeta): string {
  const ext = extensionOf(meta.name) || (meta.kind === 'image' ? 'png' : 'mp3');
  return `${meta.id}.${ext}`;
}

/* -------------------------------------------------------------------------- */
/* Loading                                                                    */
/* -------------------------------------------------------------------------- */

interface LoadResult {
  project: Project;
  /** Assets that could not be restored (their frames stay as blanks). */
  missing: string[];
}

/** Reads a `.smproj`/`.json` or project `.zip` and registers all its assets. */
export async function loadProjectFile(file: File): Promise<LoadResult> {
  const isZip =
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed' ||
    extensionOf(file.name) === 'zip';

  return isZip ? loadProjectZip(file) : loadProjectJson(file);
}

async function loadProjectJson(file: File): Promise<LoadResult> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<ProjectFile> & Unknown;

  // Accept both a wrapped project file and a bare project object.
  const rawProject = parsed.project ?? parsed;
  const project = normalizeProject(rawProject);
  const missing: string[] = [];

  for (const asset of parsed.assets ?? []) {
    if (!asset?.data) {
      missing.push(asset?.name ?? asset?.id ?? 'unknown');
      continue;
    }
    try {
      const blob = await dataUrlToBlob(asset.data);
      await assetStore.add(blob, { id: asset.id, name: asset.name, kind: asset.kind });
    } catch {
      missing.push(asset.name);
    }
  }

  return { project, missing };
}

async function loadProjectZip(file: File): Promise<LoadResult> {
  const zip = await JSZip.loadAsync(file);
  const manifest = zip.file('project.json');
  if (!manifest) {
    throw new Error('This ZIP is not a project archive (missing project.json).');
  }

  const parsed = JSON.parse(await manifest.async('string')) as Unknown & {
    project?: unknown;
    assets?: Array<AssetMeta & { file?: string }>;
  };

  const project = normalizeProject(parsed.project ?? parsed);
  const missing: string[] = [];

  for (const asset of parsed.assets ?? []) {
    const path = `assets/${asset.file ?? assetFileName(asset)}`;
    const entry = zip.file(path);
    if (!entry) {
      missing.push(asset.name);
      continue;
    }
    const raw = await entry.async('blob');
    const blob = raw.type ? raw : new Blob([raw], { type: asset.mime || mimeFromExtension(path) });
    await assetStore.add(blob, { id: asset.id, name: asset.name, kind: asset.kind });
  }

  return { project, missing };
}

/* -------------------------------------------------------------------------- */
/* Autosave + recent projects                                                 */
/* -------------------------------------------------------------------------- */

export function writeAutosave(project: Project): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.autosave,
      JSON.stringify({ savedAt: Date.now(), project }),
    );
  } catch {
    // Quota exceeded — autosave is best effort, never block the editor.
  }
}

export function readAutosave(): { project: Project; savedAt: number } | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.autosave);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; project?: unknown };
    if (!parsed.project) return null;
    return { project: normalizeProject(parsed.project), savedAt: parsed.savedAt ?? 0 };
  } catch {
    return null;
  }
}

export function clearAutosave(): void {
  window.localStorage.removeItem(STORAGE_KEYS.autosave);
}

/**
 * Recent projects.
 *
 * The list itself holds only metadata; each project's document is stored under
 * its own key so one large project can't blow the whole list's quota. The
 * binaries stay in IndexedDB (they are never garbage-collected implicitly),
 * which is what makes reopening a recent project actually work.
 */
const projectKey = (id: string) => `sms:project:${id}`;

export function readRecentProjects(): RecentProject[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.recent);
    return raw ? (JSON.parse(raw) as RecentProject[]) : [];
  } catch {
    return [];
  }
}

export function rememberRecentProject(project: Project): void {
  const entry: RecentProject = {
    id: project.id,
    name: project.name,
    updatedAt: Date.now(),
    frameCount: project.frames.length,
    thumbnail: null,
  };

  const next = [entry, ...readRecentProjects().filter((item) => item.id !== project.id)].slice(
    0,
    MAX_RECENT_PROJECTS,
  );

  try {
    window.localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(next));
    window.localStorage.setItem(projectKey(project.id), JSON.stringify(project));

    // Drop documents that fell off the end of the list.
    for (const stale of readRecentProjects().slice(MAX_RECENT_PROJECTS)) {
      window.localStorage.removeItem(projectKey(stale.id));
    }
  } catch {
    // Quota exceeded — the list is a convenience, not state we depend on.
  }
}

export function loadRecentProject(id: string): Project | null {
  try {
    const raw = window.localStorage.getItem(projectKey(id));
    return raw ? normalizeProject(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function forgetRecentProject(id: string): void {
  const next = readRecentProjects().filter((item) => item.id !== id);
  window.localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(next));
  window.localStorage.removeItem(projectKey(id));
}

export function projectFilename(project: Project, extension: string): string {
  return `${sanitizeFilename(project.name)}.${extension}`;
}
