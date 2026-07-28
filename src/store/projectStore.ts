import { create } from 'zustand';
import type {
  AudioTrack,
  Frame,
  FrameBorder,
  FrameEffect,
  FrameFilters,
  FrameId,
  FrameShadow,
  FrameTransform,
  OnionSkinSettings,
  Project,
  ProjectSettings,
  TextLayer,
  TextLayerId,
  WatermarkSettings,
} from '@/types';
import {
  DEFAULT_BORDER,
  DEFAULT_EFFECT,
  DEFAULT_FILTERS,
  DEFAULT_SHADOW,
  DEFAULT_TRANSFORM,
  cloneFrame,
  createFrame,
  createProject,
  createTextLayer,
  frameDurationForFps,
} from '@/utils/factories';
import { MAX_FRAME_MS, MAX_HISTORY, MIN_FRAME_MS } from '@/utils/constants';
import { clamp } from '@/utils/math';
import { insertAt, moveItems, shuffle } from '@/utils/array';

/**
 * Document store: the project itself plus undo/redo.
 *
 * History is snapshot based. A project document is a few hundred kilobytes of
 * plain objects at most (binaries live in the asset store), so cloning it is
 * cheaper and far less error-prone than maintaining inverse patches — and it
 * makes every action automatically undoable.
 *
 * Rapid-fire edits (dragging a slider) pass a `historyKey`; consecutive commits
 * sharing a key inside COALESCE_MS collapse into a single undo step.
 */

const COALESCE_MS = 700;

/** Grouped patch so every nested edit goes through one action. */
export interface FramePatch {
  frame?: Partial<Omit<Frame, 'id' | 'transform' | 'filters' | 'border' | 'shadow' | 'effect'>>;
  transform?: Partial<FrameTransform>;
  filters?: Partial<FrameFilters>;
  border?: Partial<FrameBorder>;
  shadow?: Partial<FrameShadow>;
  effect?: Partial<FrameEffect>;
}

interface CommitOptions {
  /** Consecutive commits with the same key merge into one undo step. */
  historyKey?: string;
  /** Skip the history stack entirely (e.g. loading a project). */
  silent?: boolean;
}

interface HistoryMarker {
  key: string;
  time: number;
}

export interface ProjectState {
  project: Project;
  past: Project[];
  future: Project[];
  /** Unsaved changes since the last explicit save. */
  dirty: boolean;
  lastSavedAt: number | null;
  lastMarker: HistoryMarker | null;
}

export interface ProjectActions {
  /* Document ------------------------------------------------------------- */
  replaceProject: (project: Project, options?: { keepHistory?: boolean }) => void;
  resetProject: (name?: string) => void;
  renameProject: (name: string) => void;
  markSaved: () => void;

  /* Settings ------------------------------------------------------------- */
  updateSettings: (patch: Partial<ProjectSettings>, options?: CommitOptions) => void;
  updateOnionSkin: (patch: Partial<OnionSkinSettings>) => void;
  updateWatermark: (patch: Partial<WatermarkSettings>, options?: CommitOptions) => void;
  setFps: (fps: number, applyToFrames?: boolean) => void;

  /* Frames --------------------------------------------------------------- */
  addFrames: (frames: Frame[], atIndex?: number) => void;
  insertBlankFrame: (atIndex: number, color?: string) => void;
  duplicateFrames: (ids: FrameId[]) => FrameId[];
  deleteFrames: (ids: FrameId[]) => void;
  patchFrames: (ids: FrameId[], patch: FramePatch, options?: CommitOptions) => void;
  setFrameDuration: (ids: FrameId[], durationMs: number, options?: CommitOptions) => void;
  resetFrames: (ids: FrameId[]) => void;
  reorderFrames: (indices: number[], toIndex: number) => void;
  reverseFrames: () => void;
  shuffleFrames: () => void;
  clearFrames: () => void;

  /* Text ----------------------------------------------------------------- */
  addText: (overrides?: Partial<TextLayer>) => TextLayerId;
  updateText: (id: TextLayerId, patch: Partial<TextLayer>, options?: CommitOptions) => void;
  duplicateText: (id: TextLayerId) => TextLayerId | null;
  deleteText: (id: TextLayerId) => void;

  /* Audio ---------------------------------------------------------------- */
  addAudioTrack: (track: AudioTrack) => void;
  updateAudioTrack: (id: string, patch: Partial<AudioTrack>, options?: CommitOptions) => void;
  deleteAudioTrack: (id: string) => void;

  /* History -------------------------------------------------------------- */
  undo: () => void;
  redo: () => void;
  clearHistory: () => void;
}

export type ProjectStore = ProjectState & ProjectActions;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function applyFramePatch(frame: Frame, patch: FramePatch): Frame {
  return {
    ...frame,
    ...patch.frame,
    transform: patch.transform ? { ...frame.transform, ...patch.transform } : frame.transform,
    filters: patch.filters ? { ...frame.filters, ...patch.filters } : frame.filters,
    border: patch.border ? { ...frame.border, ...patch.border } : frame.border,
    shadow: patch.shadow ? { ...frame.shadow, ...patch.shadow } : frame.shadow,
    effect: patch.effect ? { ...frame.effect, ...patch.effect } : frame.effect,
  };
}

export const useProjectStore = create<ProjectStore>()((set, get) => {
  /**
   * Applies `recipe` to the project, pushing the previous document onto the
   * undo stack (unless silenced or coalesced into the previous commit).
   */
  const commit = (recipe: (project: Project) => Project, options: CommitOptions = {}): void => {
    set((state) => {
      const next = recipe(state.project);
      if (next === state.project) return state;

      const updated: Project = { ...next, updatedAt: Date.now() };

      if (options.silent) {
        return { ...state, project: updated, dirty: true };
      }

      const now = Date.now();
      const marker = state.lastMarker;
      const shouldCoalesce =
        Boolean(options.historyKey) &&
        marker !== null &&
        marker.key === options.historyKey &&
        now - marker.time < COALESCE_MS;

      const past: Project[] = shouldCoalesce
        ? state.past
        : [...state.past, state.project].slice(-MAX_HISTORY);

      return {
        ...state,
        project: updated,
        past,
        future: [],
        dirty: true,
        lastMarker: options.historyKey ? { key: options.historyKey, time: now } : null,
      };
    });
  };

  const mapFrames = (
    ids: FrameId[],
    mapper: (frame: Frame) => Frame,
    options?: CommitOptions,
  ): void => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    commit(
      (project) => ({
        ...project,
        frames: project.frames.map((frame) => (idSet.has(frame.id) ? mapper(frame) : frame)),
      }),
      options,
    );
  };

  return {
    project: createProject(),
    past: [],
    future: [],
    dirty: false,
    lastSavedAt: null,
    lastMarker: null,

    /* ------------------------------------------------------------ document */

    replaceProject: (project, options) =>
      set((state) => ({
        project,
        past: options?.keepHistory ? state.past : [],
        future: [],
        dirty: false,
        lastSavedAt: Date.now(),
        lastMarker: null,
      })),

    resetProject: (name) =>
      set({
        project: createProject(name ?? 'Untitled Project'),
        past: [],
        future: [],
        dirty: false,
        lastSavedAt: null,
        lastMarker: null,
      }),

    renameProject: (name) =>
      commit((project) => ({ ...project, name }), { historyKey: 'project:name' }),

    markSaved: () => set({ dirty: false, lastSavedAt: Date.now() }),

    /* ------------------------------------------------------------ settings */

    updateSettings: (patch, options) =>
      commit(
        (project) => ({ ...project, settings: { ...project.settings, ...patch } }),
        options ?? { historyKey: 'settings' },
      ),

    updateOnionSkin: (patch) =>
      commit(
        (project) => ({
          ...project,
          settings: {
            ...project.settings,
            onionSkin: { ...project.settings.onionSkin, ...patch },
          },
        }),
        { historyKey: 'settings:onion' },
      ),

    updateWatermark: (patch, options) =>
      commit(
        (project) => ({
          ...project,
          settings: {
            ...project.settings,
            watermark: { ...project.settings.watermark, ...patch },
          },
        }),
        options ?? { historyKey: 'settings:watermark' },
      ),

    setFps: (fps, applyToFrames = false) => {
      const safeFps = clamp(Math.round(fps), 1, 60);
      commit((project) => {
        const duration = frameDurationForFps(safeFps);
        return {
          ...project,
          settings: { ...project.settings, fps: safeFps },
          frames: applyToFrames
            ? project.frames.map((frame) => ({ ...frame, durationMs: duration }))
            : project.frames,
        };
      });
    },

    /* -------------------------------------------------------------- frames */

    addFrames: (frames, atIndex) => {
      if (frames.length === 0) return;
      commit((project) => ({
        ...project,
        frames:
          atIndex === undefined
            ? [...project.frames, ...frames]
            : insertAt(project.frames, atIndex, ...frames),
      }));
    },

    insertBlankFrame: (atIndex, color = '#000000') =>
      commit((project) => {
        const blank = createFrame({
          name: 'Blank',
          durationMs: frameDurationForFps(project.settings.fps),
          blankColor: color,
        });
        return { ...project, frames: insertAt(project.frames, atIndex, blank) };
      }),

    duplicateFrames: (ids) => {
      if (ids.length === 0) return [];
      const idSet = new Set(ids);
      const created: FrameId[] = [];

      commit((project) => {
        const frames: Frame[] = [];
        for (const frame of project.frames) {
          frames.push(frame);
          if (idSet.has(frame.id)) {
            const copy = cloneFrame(frame, ' copy');
            created.push(copy.id);
            frames.push(copy);
          }
        }
        return { ...project, frames };
      });

      return created;
    },

    deleteFrames: (ids) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      commit((project) => ({
        ...project,
        frames: project.frames.filter((frame) => !idSet.has(frame.id)),
      }));
    },

    patchFrames: (ids, patch, options) =>
      mapFrames(ids, (frame) => applyFramePatch(frame, patch), options),

    setFrameDuration: (ids, durationMs, options) => {
      const safe = clamp(Math.round(durationMs), MIN_FRAME_MS, MAX_FRAME_MS);
      mapFrames(ids, (frame) => ({ ...frame, durationMs: safe }), options ?? {
        historyKey: 'frame:duration',
      });
    },

    resetFrames: (ids) =>
      mapFrames(ids, (frame) => ({
        ...frame,
        transform: { ...DEFAULT_TRANSFORM },
        filters: { ...DEFAULT_FILTERS },
        border: { ...DEFAULT_BORDER },
        shadow: { ...DEFAULT_SHADOW },
        effect: { ...DEFAULT_EFFECT },
      })),

    reorderFrames: (indices, toIndex) =>
      commit((project) => ({
        ...project,
        frames: moveItems(project.frames, indices, toIndex),
      })),

    reverseFrames: () =>
      commit((project) => ({ ...project, frames: [...project.frames].reverse() })),

    shuffleFrames: () => commit((project) => ({ ...project, frames: shuffle(project.frames) })),

    clearFrames: () => commit((project) => ({ ...project, frames: [] })),

    /* ---------------------------------------------------------------- text */

    addText: (overrides) => {
      const layer = createTextLayer(overrides);
      commit((project) => ({ ...project, texts: [...project.texts, layer] }));
      return layer.id;
    },

    updateText: (id, patch, options) =>
      commit(
        (project) => ({
          ...project,
          texts: project.texts.map((text) => (text.id === id ? { ...text, ...patch } : text)),
        }),
        options ?? { historyKey: `text:${id}` },
      ),

    duplicateText: (id) => {
      const source = get().project.texts.find((text) => text.id === id);
      if (!source) return null;
      const copy = createTextLayer({ ...source, id: undefined, y: clamp(source.y + 0.06, 0, 1) });
      commit((project) => ({ ...project, texts: [...project.texts, copy] }));
      return copy.id;
    },

    deleteText: (id) =>
      commit((project) => ({
        ...project,
        texts: project.texts.filter((text) => text.id !== id),
      })),

    /* --------------------------------------------------------------- audio */

    addAudioTrack: (track) =>
      commit((project) => ({ ...project, audio: [...project.audio, track] })),

    updateAudioTrack: (id, patch, options) =>
      commit(
        (project) => ({
          ...project,
          audio: project.audio.map((track) => (track.id === id ? { ...track, ...patch } : track)),
        }),
        options ?? { historyKey: `audio:${id}` },
      ),

    deleteAudioTrack: (id) =>
      commit((project) => ({
        ...project,
        audio: project.audio.filter((track) => track.id !== id),
      })),

    /* ------------------------------------------------------------- history */

    undo: () =>
      set((state) => {
        const previous = state.past.at(-1);
        if (!previous) return state;
        return {
          ...state,
          project: previous,
          past: state.past.slice(0, -1),
          future: [state.project, ...state.future].slice(0, MAX_HISTORY),
          dirty: true,
          lastMarker: null,
        };
      }),

    redo: () =>
      set((state) => {
        const next = state.future[0];
        if (!next) return state;
        return {
          ...state,
          project: next,
          past: [...state.past, state.project].slice(-MAX_HISTORY),
          future: state.future.slice(1),
          dirty: true,
          lastMarker: null,
        };
      }),

    clearHistory: () => set({ past: [], future: [], lastMarker: null }),
  };
});

/* -------------------------------------------------------------------------- */
/* Selectors                                                                  */
/* -------------------------------------------------------------------------- */

export const selectFrames = (state: ProjectStore): Frame[] => state.project.frames;
export const selectSettings = (state: ProjectStore): ProjectSettings => state.project.settings;
export const selectCanUndo = (state: ProjectStore): boolean => state.past.length > 0;
export const selectCanRedo = (state: ProjectStore): boolean => state.future.length > 0;

/** Total movie length in milliseconds (sum of visible frame durations). */
export function getTotalDuration(frames: Frame[]): number {
  return frames.reduce((total, frame) => total + (frame.hidden ? 0 : frame.durationMs), 0);
}

/** Every asset id the project still references — used for garbage collection. */
export function getReferencedAssetIds(project: Project): string[] {
  const ids: string[] = [];
  for (const frame of project.frames) if (frame.assetId) ids.push(frame.assetId);
  for (const track of project.audio) ids.push(track.assetId);
  if (project.settings.watermark.assetId) ids.push(project.settings.watermark.assetId);
  return ids;
}
