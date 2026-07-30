import type { ExportResolution, ExportSettings, FrameEffectType, TextAnimation } from '@/types';

export const APP_NAME = 'Stop Motion Studio';
export const SCHEMA_VERSION = 1;

/** The importer accepts at most this many images from a ZIP. */
export const MAX_FRAMES = 60;

export const DEFAULT_FPS = 12;
export const DEFAULT_WIDTH = 1920;
export const DEFAULT_HEIGHT = 1080;

/** Duration bounds for a single frame, in milliseconds. */
export const MIN_FRAME_MS = 20;
export const MAX_FRAME_MS = 10_000;

export const RESOLUTION_PRESETS: Record<Exclude<ExportResolution, 'source'>, [number, number]> = {
  '720p': [1280, 720],
  '1080p': [1920, 1080],
  '4k': [3840, 2160],
};

export const CANVAS_PRESETS: Array<{ label: string; width: number; height: number }> = [
  { label: 'HD 1920 × 1080', width: 1920, height: 1080 },
  { label: 'HD 1280 × 720', width: 1280, height: 720 },
  { label: '4K 3840 × 2160', width: 3840, height: 2160 },
  { label: 'Square 1080 × 1080', width: 1080, height: 1080 },
  { label: 'Vertical 1080 × 1920', width: 1080, height: 1920 },
  { label: 'Classic 1440 × 1080', width: 1440, height: 1080 },
];

/** Web-safe font stacks — no network fetch, so exports match the preview. */
export const FONT_OPTIONS = [
  { label: 'Inter / System', value: 'Inter, system-ui, sans-serif' },
  { label: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Times', value: '"Times New Roman", Times, serif' },
  { label: 'Courier', value: '"Courier New", Courier, monospace' },
  { label: 'Impact', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Trebuchet', value: '"Trebuchet MS", sans-serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Comic Sans', value: '"Comic Sans MS", cursive' },
] as const;

export const EFFECT_LABELS: Record<FrameEffectType, string> = {
  none: 'None',
  fade: 'Fade',
  crossfade: 'Cross Fade',
  zoom: 'Zoom',
  pan: 'Pan',
  kenburns: 'Ken Burns',
  flash: 'Flash',
  shake: 'Shake',
  blur: 'Blur Transition',
  bounce: 'Bounce In',
  spin: 'Spin In',
  pulse: 'Pulse',
  slide: 'Slide In',
  wobble: 'Wobble',
  float: 'Float',
};

export const EFFECT_DESCRIPTIONS: Record<FrameEffectType, string> = {
  none: 'Hold the frame exactly as it is.',
  fade: 'Fade the frame up from the background.',
  crossfade: 'Dissolve from the previous frame into this one.',
  zoom: 'Push in gently while the frame is on screen.',
  pan: 'Glide across the frame in one direction.',
  kenburns: 'Combined slow zoom and pan — the documentary look.',
  flash: 'A single bright pop at the start of the frame.',
  shake: 'Handheld camera wobble.',
  blur: 'Resolve from blurred to sharp.',
  bounce: 'Springs in from small with a bouncy overshoot.',
  spin: 'Rotates and scales into place — set the spin with Direction.',
  pulse: 'A gentle rhythmic zoom in and out, all the way through.',
  slide: 'Slides in from the chosen Direction and settles.',
  wobble: 'A playful side-to-side tilt that settles — great for stop-motion.',
  float: 'Drifts up and down like it is gently floating.',
};

/** Frame effects grouped for the UI: classic transitions vs. motion animations. */
export const FRAME_TRANSITION_EFFECTS: FrameEffectType[] = [
  'none',
  'fade',
  'crossfade',
  'zoom',
  'pan',
  'kenburns',
  'flash',
  'shake',
  'blur',
];

export const FRAME_ANIMATION_EFFECTS: FrameEffectType[] = [
  'bounce',
  'spin',
  'pulse',
  'slide',
  'wobble',
  'float',
];

/** Kid-friendly emoji stickers offered in the Text panel. */
export const STICKER_EMOJIS = [
  '😀', '😎', '😍', '🤩', '😂', '🥳', '😜', '😮',
  '👍', '👏', '🙌', '💪', '❤️', '🔥', '⭐', '✨',
  '🌈', '⚡', '🎉', '🎈', '🎁', '🏆', '👑', '💎',
  '🚀', '⚽', '🏀', '🎮', '🐶', '🐱', '🦄', '🐢',
  '☀️', '🌙', '☁️', '🍕', '🍔', '🍦', '🍩', '💯',
  '✅', '❓', '❗', '💥', '💫', '🎵', '🎶', '🌟',
] as const;

export const TEXT_ANIMATION_LABELS: Record<TextAnimation, string> = {
  none: 'None',
  fade: 'Fade',
  'slide-left': 'Slide Left',
  'slide-right': 'Slide Right',
  zoom: 'Zoom',
  pop: 'Pop',
  typewriter: 'Typewriter',
};

/** One-click export configurations offered in the export dialog. */
export interface ExportPreset {
  id: string;
  label: string;
  description: string;
  settings: Partial<ExportSettings>;
}

export const EXPORT_PRESETS: ExportPreset[] = [
  {
    id: 'web-1080',
    label: 'Web 1080p',
    description: 'MP4 · 1080p · high quality',
    settings: { format: 'mp4', resolution: '1080p', quality: 'high', fps: 24 },
  },
  {
    id: 'social-gif',
    label: 'Social GIF',
    description: 'Looping GIF · 720p · 12 fps',
    settings: { format: 'gif', resolution: '720p', quality: 'medium', fps: 12, loop: true },
  },
  {
    id: 'archive',
    label: 'Archive 4K',
    description: 'MP4 · 4K · maximum quality',
    settings: { format: 'mp4', resolution: '4k', quality: 'max', fps: 30 },
  },
  {
    id: 'frames',
    label: 'Frame Pack',
    description: 'ZIP of rendered PNG frames',
    settings: { format: 'zip', resolution: 'source', quality: 'high' },
  },
];

/** localStorage / IndexedDB keys. */
export const STORAGE_KEYS = {
  autosave: 'sms:autosave:v1',
  recent: 'sms:recent:v1',
  theme: 'sms:theme:v1',
  preferences: 'sms:prefs:v1',
} as const;

export const AUTOSAVE_INTERVAL_MS = 8_000;
export const MAX_HISTORY = 60;
export const MAX_RECENT_PROJECTS = 8;
