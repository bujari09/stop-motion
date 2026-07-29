import { create } from 'zustand';
import type {
  ExportProgress,
  Frame,
  FrameId,
  ImportProgress,
  ModalName,
  PlaybackSpeed,
  Selection,
  SidebarTab,
  Theme,
  Toast,
  ToastVariant,
} from '@/types';
import { createId } from '@/utils/id';
import { clamp } from '@/utils/math';
import { STORAGE_KEYS } from '@/utils/constants';

/**
 * Ephemeral editor state: selection, playback, panels, notifications.
 *
 * Nothing here belongs in the saved document, and nothing here is undoable —
 * keeping it out of `projectStore` means slider drags and playhead moves never
 * pollute the undo stack or re-render the timeline document tree.
 */

interface UIState {
  theme: Theme;
  /** Reopen the autosaved document on startup instead of a blank project. */
  restoreSession: boolean;
  sidebarTab: SidebarTab;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  fullscreenPreview: boolean;

  /* Selection + playhead */
  selection: Selection;
  currentFrameIndex: number;

  /* Playback */
  isPlaying: boolean;
  loop: boolean;
  speed: PlaybackSpeed;
  /** Elapsed time inside the current frame, in ms — drives effects. */
  frameElapsedMs: number;

  /* Timeline */
  timelineZoom: number;
  frameSearch: string;
  snapEnabled: boolean;

  /* Clipboard (frames) */
  clipboard: Frame[];

  /* Overlays */
  modal: ModalName;
  toasts: Toast[];
  importProgress: ImportProgress;
  exportProgress: ExportProgress;
}

interface UIActions {
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setRestoreSession: (value: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  setFullscreenPreview: (value: boolean) => void;

  select: (selection: Selection) => void;
  selectFrame: (id: FrameId, index: number, mode?: 'replace' | 'toggle' | 'range') => void;
  selectFrames: (ids: FrameId[]) => void;
  clearSelection: () => void;
  setCurrentFrameIndex: (index: number) => void;

  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  stop: () => void;
  setLoop: (loop: boolean) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  setFrameElapsed: (ms: number) => void;

  setTimelineZoom: (zoom: number) => void;
  setFrameSearch: (query: string) => void;
  setSnapEnabled: (value: boolean) => void;

  setClipboard: (frames: Frame[]) => void;

  openModal: (modal: ModalName) => void;
  closeModal: () => void;

  pushToast: (toast: Omit<Toast, 'id'> | { title: string; variant?: ToastVariant; description?: string; duration?: number }) => string;
  dismissToast: (id: string) => void;

  setImportProgress: (progress: Partial<ImportProgress>) => void;
  resetImportProgress: () => void;
  setExportProgress: (progress: Partial<ExportProgress>) => void;
  resetExportProgress: () => void;
}

export type UIStore = UIState & UIActions;

const IDLE_IMPORT: ImportProgress = { active: false, progress: 0, message: '', skipped: [] };
const IDLE_EXPORT: ExportProgress = { progress: 0, stage: 'idle', message: '' };

/** Anchor for shift-click range selection in the timeline. */
let selectionAnchor = 0;

/**
 * Dark is the product default — an editor viewport reads better against a dark
 * chrome — so the system preference only applies once the user has never chosen.
 */
function readTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem(STORAGE_KEYS.theme);
  return stored === 'light' || stored === 'dark' ? stored : 'dark';
}

/**
 * Persisted device preferences. Startup opens a fresh, empty project by default;
 * reopening the last session is an explicit opt-in the user turns on in Settings.
 */
function readPreferences(): { restoreSession: boolean } {
  const fallback = { restoreSession: false };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.preferences);
    if (!raw) return fallback;
    const prefs = JSON.parse(raw) as { restoreSession?: boolean };
    return { restoreSession: prefs.restoreSession === true };
  } catch {
    return fallback;
  }
}

function writePreference(patch: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.preferences);
    const prefs = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    window.localStorage.setItem(STORAGE_KEYS.preferences, JSON.stringify({ ...prefs, ...patch }));
  } catch {
    /* storage unavailable — preference simply won't persist */
  }
}

export const useUIStore = create<UIStore>()((set, get) => ({
  theme: readTheme(),
  restoreSession: readPreferences().restoreSession,
  sidebarTab: 'frames',
  leftPanelOpen: true,
  rightPanelOpen: true,
  fullscreenPreview: false,

  selection: { kind: 'none' },
  currentFrameIndex: 0,

  isPlaying: false,
  loop: true,
  speed: 1,
  frameElapsedMs: 0,

  timelineZoom: 1,
  frameSearch: '',
  snapEnabled: true,

  clipboard: [],

  modal: null,
  toasts: [],
  importProgress: IDLE_IMPORT,
  exportProgress: IDLE_EXPORT,

  /* --------------------------------------------------------------- chrome */

  setTheme: (theme) => {
    set({ theme });
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
      window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    }
  },

  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),

  setRestoreSession: (restoreSession) => {
    set({ restoreSession });
    writePreference({ restoreSession });
  },

  setSidebarTab: (sidebarTab) => set({ sidebarTab, leftPanelOpen: true }),
  toggleLeftPanel: () => set((state) => ({ leftPanelOpen: !state.leftPanelOpen })),
  toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),
  setFullscreenPreview: (fullscreenPreview) => set({ fullscreenPreview }),

  /* ------------------------------------------------------------ selection */

  select: (selection) => set({ selection }),

  selectFrame: (id, index, mode = 'replace') =>
    set((state) => {
      const current = state.selection.kind === 'frames' ? state.selection.ids : [];

      if (mode === 'toggle') {
        const ids = current.includes(id)
          ? current.filter((value) => value !== id)
          : [...current, id];
        selectionAnchor = index;
        return {
          selection: ids.length ? { kind: 'frames', ids } : { kind: 'none' },
          currentFrameIndex: index,
        };
      }

      if (mode === 'range') {
        // Range selection is resolved by the caller (it owns the frame list);
        // here we just move the playhead and keep the anchor.
        return { currentFrameIndex: index };
      }

      selectionAnchor = index;
      return { selection: { kind: 'frames', ids: [id] }, currentFrameIndex: index };
    }),

  selectFrames: (ids) =>
    set({ selection: ids.length ? { kind: 'frames', ids } : { kind: 'none' } }),

  clearSelection: () => set({ selection: { kind: 'none' } }),

  setCurrentFrameIndex: (index) =>
    set({ currentFrameIndex: Math.max(0, index), frameElapsedMs: 0 }),

  /* ------------------------------------------------------------- playback */

  play: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
  stop: () => set({ isPlaying: false, currentFrameIndex: 0, frameElapsedMs: 0 }),
  setLoop: (loop) => set({ loop }),
  setSpeed: (speed) => set({ speed }),
  setFrameElapsed: (frameElapsedMs) => set({ frameElapsedMs }),

  /* ------------------------------------------------------------- timeline */

  setTimelineZoom: (zoom) => set({ timelineZoom: clamp(zoom, 0.5, 2.5) }),
  setFrameSearch: (frameSearch) => set({ frameSearch }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),

  setClipboard: (clipboard) => set({ clipboard }),

  /* --------------------------------------------------------------- modals */

  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),

  /* --------------------------------------------------------------- toasts */

  pushToast: (input) => {
    const id = createId('tst');
    const toast: Toast = {
      id,
      title: input.title,
      description: input.description,
      variant: ('variant' in input && input.variant) || 'info',
      duration: 'duration' in input && input.duration !== undefined ? input.duration : 4000,
    };
    set((state) => ({ toasts: [...state.toasts, toast].slice(-4) }));
    return id;
  },

  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  /* ------------------------------------------------------------- progress */

  setImportProgress: (progress) =>
    set((state) => ({ importProgress: { ...state.importProgress, ...progress } })),
  resetImportProgress: () => set({ importProgress: IDLE_IMPORT }),

  setExportProgress: (progress) =>
    set((state) => ({ exportProgress: { ...state.exportProgress, ...progress } })),
  resetExportProgress: () => set({ exportProgress: IDLE_EXPORT }),
}));

/** Anchor index used for shift-click ranges in the timeline. */
export function getSelectionAnchor(): number {
  return selectionAnchor;
}

export function setSelectionAnchor(index: number): void {
  selectionAnchor = index;
}

/* -------------------------------------------------------------------------- */
/* Selectors                                                                  */
/* -------------------------------------------------------------------------- */

export const selectSelectedFrameIds = (state: UIStore): FrameId[] =>
  state.selection.kind === 'frames' ? state.selection.ids : [];

/** Convenience for imperative code outside React (services, shortcuts). */
export const toast = {
  info: (title: string, description?: string) =>
    useUIStore.getState().pushToast({ title, description, variant: 'info' }),
  success: (title: string, description?: string) =>
    useUIStore.getState().pushToast({ title, description, variant: 'success' }),
  warning: (title: string, description?: string) =>
    useUIStore.getState().pushToast({ title, description, variant: 'warning' }),
  error: (title: string, description?: string) =>
    useUIStore.getState().pushToast({ title, description, variant: 'error', duration: 6000 }),
};
