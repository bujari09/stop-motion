/**
 * Core domain model.
 *
 * Everything in this file is plain, JSON-serialisable data: it is what gets
 * written to a `.smproj` file, to localStorage autosave and into the project
 * ZIP. Binary payloads (images, audio) never live here — they are referenced by
 * `assetId` and stored in the asset store (IndexedDB + in-memory cache).
 */

export type AssetId = string;
export type FrameId = string;
export type TextLayerId = string;
export type AudioTrackId = string;

/* -------------------------------------------------------------------------- */
/* Frames                                                                     */
/* -------------------------------------------------------------------------- */

/** Colour/appearance filters. 100 is neutral for brightness/contrast/saturation. */
export interface FrameFilters {
  /** 0–200, 100 = unchanged */
  brightness: number;
  /** 0–200, 100 = unchanged */
  contrast: number;
  /** 0–200, 100 = unchanged */
  saturation: number;
  /** 0–100 (%) */
  opacity: number;
  /** Blur radius in pixels (relative to the project resolution). */
  blur: number;
  /** 0–100 (%) */
  grayscale: number;
  /** 0–100 (%) */
  sepia: number;
}

/** Crop window in normalised image coordinates (0–1). */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrameTransform {
  /** Degrees, clockwise. */
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  /** 1 = fit to canvas. */
  scale: number;
  /** Offset as a fraction of canvas width/height (-1 … 1). */
  offsetX: number;
  offsetY: number;
  crop: CropRect | null;
}

export interface FrameBorder {
  enabled: boolean;
  /** Width as a percentage of the canvas' smaller side. */
  width: number;
  color: string;
  /** Corner radius as a percentage of the canvas' smaller side. */
  radius: number;
}

export interface FrameShadow {
  enabled: boolean;
  /** Blur radius, % of the canvas' smaller side. */
  blur: number;
  offsetX: number;
  offsetY: number;
  color: string;
}

export const FRAME_EFFECTS = [
  'none',
  'fade',
  'crossfade',
  'zoom',
  'pan',
  'kenburns',
  'flash',
  'shake',
  'blur',
  // Entrance / motion animations (grouped separately in the UI).
  'bounce',
  'spin',
  'pulse',
  'slide',
  'wobble',
  'float',
] as const;

export type FrameEffectType = (typeof FRAME_EFFECTS)[number];

export interface FrameEffect {
  type: FrameEffectType;
  /** 0–100, meaning depends on the effect (zoom amount, shake distance, …). */
  intensity: number;
  /** Direction for directional effects (pan / ken burns). */
  direction: 'left' | 'right' | 'up' | 'down';
}

export interface Frame {
  id: FrameId;
  /** `null` for blank/solid-colour frames. */
  assetId: AssetId | null;
  /**
   * What the clip's pixels come from. `image` (default/undefined) draws a still;
   * `video` draws the live frame of a video asset seeked to the playhead.
   */
  source?: 'image' | 'video';
  /** Video clips only: offset into the source video where this clip starts, ms. */
  trimStartMs?: number;
  name: string;
  /** How long this frame is held, in milliseconds. For video, the clip length. */
  durationMs: number;
  transform: FrameTransform;
  filters: FrameFilters;
  border: FrameBorder;
  shadow: FrameShadow;
  effect: FrameEffect;
  /** Fill colour used when `assetId` is null. */
  blankColor: string;
  /** Free-form user annotation, searchable from the timeline. */
  note: string;
  hidden: boolean;
}

/* -------------------------------------------------------------------------- */
/* Text layers                                                                */
/* -------------------------------------------------------------------------- */

export const TEXT_ANIMATIONS = [
  'none',
  'fade',
  'slide-left',
  'slide-right',
  'zoom',
  'pop',
  'typewriter',
] as const;

export type TextAnimation = (typeof TEXT_ANIMATIONS)[number];

export interface TextLayer {
  id: TextLayerId;
  content: string;
  fontFamily: string;
  /** Font size in project pixels. */
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  backgroundEnabled: boolean;
  backgroundColor: string;
  /** Padding around the text box when a background is drawn, in project px. */
  backgroundPadding: number;
  /** 0–100 (%) */
  opacity: number;
  rotation: number;
  /** Anchor position, normalised to the canvas (0–1). */
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
  animation: TextAnimation;
  /** Animation length in milliseconds. */
  animationDurationMs: number;
  /** First frame index the layer is visible on. */
  startFrame: number;
  /** Last frame index (inclusive); `null` means "through the end". */
  endFrame: number | null;
  /**
   * Time-based visibility, in ms from the movie start. When `startMs` is set it
   * takes precedence over the frame-based window above — which is what makes
   * text usable over long video clips (one clip is a single "frame").
   */
  startMs?: number;
  /** End time in ms; `null`/undefined means "through the end". */
  endMs?: number | null;
  visible: boolean;
  locked: boolean;
}

/* -------------------------------------------------------------------------- */
/* Audio                                                                      */
/* -------------------------------------------------------------------------- */

export interface AudioTrack {
  id: AudioTrackId;
  assetId: AssetId;
  name: string;
  /** Full decoded length of the source file, in seconds. */
  duration: number;
  /** Trim window into the source, in seconds. */
  trimStart: number;
  trimEnd: number;
  /** Where the (trimmed) clip starts on the movie timeline, in seconds. */
  offset: number;
  /** 0–100 (%) */
  volume: number;
  /** Seconds. */
  fadeIn: number;
  fadeOut: number;
  loop: boolean;
  muted: boolean;
}

/* -------------------------------------------------------------------------- */
/* Project                                                                    */
/* -------------------------------------------------------------------------- */

export interface OnionSkinSettings {
  enabled: boolean;
  /** Number of previous frames to ghost (1–3). */
  before: 1 | 2 | 3;
  /** Number of following frames to ghost (0–3). */
  after: 0 | 1 | 2 | 3;
  /** 0–100 (%) applied to the closest ghost; further ghosts fall off. */
  opacity: number;
  /** Tint ghosts red/blue like traditional onion skinning. */
  tint: boolean;
}

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  assetId: AssetId | null;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  /** 0–100 (%) */
  opacity: number;
  /** Size as a percentage of canvas width. */
  size: number;
  color: string;
}

export interface ProjectSettings {
  fps: number;
  width: number;
  height: number;
  /** Canvas background colour (also used as letterbox colour). */
  background: string;
  /** How images are laid into the canvas. */
  fit: 'contain' | 'cover';
  onionSkin: OnionSkinSettings;
  watermark: WatermarkSettings;
}

export interface Project {
  id: string;
  name: string;
  /** Schema version — bumped when the on-disk format changes. */
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
  settings: ProjectSettings;
  frames: Frame[];
  texts: TextLayer[];
  audio: AudioTrack[];
}

/* -------------------------------------------------------------------------- */
/* Assets                                                                     */
/* -------------------------------------------------------------------------- */

export type AssetKind = 'image' | 'audio' | 'video';

export interface AssetMeta {
  id: AssetId;
  kind: AssetKind;
  name: string;
  mime: string;
  size: number;
  /** Intrinsic pixel size — images only. */
  width?: number;
  height?: number;
  /** Seconds — audio only. */
  duration?: number;
}

export interface AssetRecord extends AssetMeta {
  blob: Blob;
}

/* -------------------------------------------------------------------------- */
/* Export                                                                     */
/* -------------------------------------------------------------------------- */

export const EXPORT_FORMATS = ['mp4', 'gif', 'zip', 'png'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_RESOLUTIONS = ['source', '720p', '1080p', '4k'] as const;
export type ExportResolution = (typeof EXPORT_RESOLUTIONS)[number];

export type ExportQuality = 'low' | 'medium' | 'high' | 'max';

export interface ExportSettings {
  format: ExportFormat;
  resolution: ExportResolution;
  fps: number;
  quality: ExportQuality;
  filename: string;
  includeAudio: boolean;
  /** GIF only. */
  loop: boolean;
  /** Bake text layers / effects into the exported frames. */
  includeOverlays: boolean;
}

export interface ExportProgress {
  /** 0–1 */
  progress: number;
  stage: 'idle' | 'preparing' | 'rendering' | 'encoding' | 'packaging' | 'done' | 'error';
  message: string;
}

/* -------------------------------------------------------------------------- */
/* Project file format                                                        */
/* -------------------------------------------------------------------------- */

/** A `.smproj` JSON file: the project plus base64-inlined assets. */
export interface ProjectFile {
  kind: 'stop-motion-studio-project';
  schemaVersion: number;
  project: Project;
  assets: Array<AssetMeta & { data: string }>;
}

export interface RecentProject {
  id: string;
  name: string;
  updatedAt: number;
  frameCount: number;
  /** Small data-URL poster of the first frame. */
  thumbnail: string | null;
}
