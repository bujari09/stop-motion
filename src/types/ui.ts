import type { FrameId, TextLayerId, AudioTrackId } from './project';

export type Theme = 'dark' | 'light';

export const SIDEBAR_TABS = ['project', 'frames', 'text', 'audio', 'effects'] as const;
export type SidebarTab = (typeof SIDEBAR_TABS)[number];

export const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export const FPS_OPTIONS = [5, 8, 10, 12, 15, 24, 30] as const;

/** What the right-hand properties panel is currently inspecting. */
export type Selection =
  | { kind: 'none' }
  | { kind: 'frames'; ids: FrameId[] }
  | { kind: 'text'; id: TextLayerId }
  | { kind: 'audio'; id: AudioTrackId };

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  /** Milliseconds; `0` keeps the toast until dismissed. */
  duration: number;
}

export interface ImportProgress {
  active: boolean;
  /** 0–1 */
  progress: number;
  message: string;
  /** Files that were skipped because they are not supported images. */
  skipped: string[];
}

export type ModalName = 'export' | 'settings' | 'shortcuts' | 'import' | 'recent' | null;
