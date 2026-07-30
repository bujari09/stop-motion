import type {
  AssetId,
  AudioTrack,
  ExportSettings,
  Frame,
  FrameBorder,
  FrameEffect,
  FrameFilters,
  FrameShadow,
  FrameTransform,
  Project,
  ProjectSettings,
  TextLayer,
} from '@/types';
import { createId } from './id';
import {
  DEFAULT_FPS,
  DEFAULT_HEIGHT,
  DEFAULT_WIDTH,
  SCHEMA_VERSION,
  APP_NAME,
} from './constants';

/* -------------------------------------------------------------------------- */
/* Neutral defaults                                                           */
/* -------------------------------------------------------------------------- */

export const DEFAULT_FILTERS: FrameFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  opacity: 100,
  blur: 0,
  grayscale: 0,
  sepia: 0,
};

export const DEFAULT_TRANSFORM: FrameTransform = {
  rotation: 0,
  flipH: false,
  flipV: false,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  crop: null,
};

export const DEFAULT_BORDER: FrameBorder = {
  enabled: false,
  width: 2,
  color: '#ffffff',
  radius: 0,
};

export const DEFAULT_SHADOW: FrameShadow = {
  enabled: false,
  blur: 4,
  offsetX: 0,
  offsetY: 2,
  color: '#000000',
};

export const DEFAULT_EFFECT: FrameEffect = {
  type: 'none',
  intensity: 40,
  direction: 'left',
};

export const DEFAULT_SETTINGS: ProjectSettings = {
  fps: DEFAULT_FPS,
  width: DEFAULT_WIDTH,
  height: DEFAULT_HEIGHT,
  background: '#000000',
  fit: 'contain',
  onionSkin: {
    enabled: false,
    before: 1,
    after: 0,
    opacity: 35,
    tint: false,
  },
  watermark: {
    enabled: false,
    text: APP_NAME,
    assetId: null,
    position: 'bottom-right',
    opacity: 60,
    size: 14,
    color: '#ffffff',
  },
};

/* -------------------------------------------------------------------------- */
/* Factories                                                                  */
/* -------------------------------------------------------------------------- */

export function frameDurationForFps(fps: number): number {
  return Math.round(1000 / Math.max(1, fps));
}

export interface CreateFrameOptions {
  assetId?: AssetId | null;
  name?: string;
  durationMs?: number;
  blankColor?: string;
}

export function createFrame({
  assetId = null,
  name = 'Frame',
  durationMs = frameDurationForFps(DEFAULT_FPS),
  blankColor = '#000000',
}: CreateFrameOptions = {}): Frame {
  return {
    id: createId('frm'),
    assetId,
    name,
    durationMs,
    transform: { ...DEFAULT_TRANSFORM },
    filters: { ...DEFAULT_FILTERS },
    border: { ...DEFAULT_BORDER },
    shadow: { ...DEFAULT_SHADOW },
    effect: { ...DEFAULT_EFFECT },
    blankColor,
    note: '',
    hidden: false,
  };
}

export interface CreateVideoFrameOptions {
  assetId: AssetId;
  name?: string;
  /** Clip length on the timeline, ms (defaults to the whole source). */
  durationMs: number;
  /** Offset into the source video, ms. */
  trimStartMs?: number;
}

/** A timeline clip whose pixels come from a live video element. */
export function createVideoFrame({
  assetId,
  name = 'Video',
  durationMs,
  trimStartMs = 0,
}: CreateVideoFrameOptions): Frame {
  return {
    ...createFrame({ assetId, name, durationMs }),
    source: 'video',
    trimStartMs,
  };
}

/** Deep clone of a frame with a fresh id — used by duplicate & copy/paste. */
export function cloneFrame(frame: Frame, nameSuffix = ''): Frame {
  return {
    ...frame,
    id: createId('frm'),
    name: nameSuffix ? `${frame.name}${nameSuffix}` : frame.name,
    transform: { ...frame.transform, crop: frame.transform.crop ? { ...frame.transform.crop } : null },
    filters: { ...frame.filters },
    border: { ...frame.border },
    shadow: { ...frame.shadow },
    effect: { ...frame.effect },
  };
}

export function createTextLayer(overrides: Partial<TextLayer> = {}): TextLayer {
  return {
    content: 'Your text here',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 72,
    bold: true,
    italic: false,
    underline: false,
    color: '#ffffff',
    backgroundEnabled: false,
    backgroundColor: '#000000',
    backgroundPadding: 16,
    opacity: 100,
    rotation: 0,
    x: 0.5,
    y: 0.85,
    align: 'center',
    animation: 'fade',
    animationDurationMs: 600,
    startFrame: 0,
    endFrame: null,
    // New text is timed in real time (whole movie) so it works over video clips.
    startMs: 0,
    endMs: null,
    visible: true,
    locked: false,
    ...overrides,
    // Always last: an explicit `id: undefined` in the overrides (duplicate flow)
    // must still produce a fresh id.
    id: overrides.id ?? createId('txt'),
  };
}

export function createAudioTrack(
  assetId: AssetId,
  name: string,
  duration: number,
  overrides: Partial<AudioTrack> = {},
): AudioTrack {
  return {
    assetId,
    name,
    duration,
    trimStart: 0,
    trimEnd: duration,
    offset: 0,
    volume: 100,
    fadeIn: 0,
    fadeOut: 0,
    loop: false,
    muted: false,
    ...overrides,
    id: overrides.id ?? createId('aud'),
  };
}

export function createProject(name = 'Untitled Project', overrides: Partial<Project> = {}): Project {
  const now = Date.now();
  return {
    name,
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    settings: structuredClone(DEFAULT_SETTINGS),
    frames: [],
    texts: [],
    audio: [],
    ...overrides,
    id: overrides.id ?? createId('prj'),
  };
}

export function createExportSettings(project: Project): ExportSettings {
  return {
    format: 'mp4',
    resolution: '1080p',
    fps: project.settings.fps,
    quality: 'high',
    filename: project.name,
    includeAudio: project.audio.length > 0,
    loop: true,
    includeOverlays: true,
  };
}
