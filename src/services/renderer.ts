import type { Frame, ProjectSettings, TextLayer, WatermarkSettings } from '@/types';
import { clamp, easing, lerp } from '@/utils/math';
import { hexToRgba } from '@/utils/color';

/**
 * The single source of truth for "what a frame looks like".
 *
 * Both the live preview and the exporter call `renderScene`, so what you see in
 * the player is exactly what gets encoded — only the canvas size differs. Every
 * pixel-based parameter (blur, border width, shadow, font size) is expressed
 * relative to the project resolution and multiplied by `scale`, which keeps a
 * 4K export visually identical to a 480px preview.
 */

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Intrinsic pixel size of any drawable source (video element or bitmap). */
function intrinsicSize(
  src: CanvasImageSource | null,
  fallbackW: number,
  fallbackH: number,
): { width: number; height: number } {
  if (!src) return { width: fallbackW, height: fallbackH };
  const video = src as HTMLVideoElement;
  if (typeof video.videoWidth === 'number' && video.videoWidth > 0) {
    return { width: video.videoWidth, height: video.videoHeight };
  }
  const bitmap = src as ImageBitmap;
  return { width: bitmap.width || fallbackW, height: bitmap.height || fallbackH };
}

export interface FrameLayer {
  frame: Frame;
  /** Any drawable source — a decoded still or a live video element. */
  bitmap: CanvasImageSource | null;
  /** 0–1 progress through this frame's own duration. */
  progress: number;
  /** Extra multiplier applied on top of the frame's own opacity (onion skin). */
  alpha?: number;
  /** Traditional red/blue onion-skin tint. */
  tint?: 'red' | 'blue' | null;
}

export interface TextRenderItem {
  layer: TextLayer;
  /** 0–1 progress of the layer's entrance animation. */
  progress: number;
}

export interface RenderScene {
  settings: ProjectSettings;
  /** The frame currently on screen (null renders just the background). */
  current: FrameLayer | null;
  /** Frame underneath, used by the cross-fade transition. */
  previous?: FrameLayer | null;
  /** Onion-skin ghosts, composited over the current frame. */
  ghosts?: FrameLayer[];
  texts?: TextRenderItem[];
  watermarkBitmap?: ImageBitmap | null;
  /** When false, texts / watermark / effects are skipped (raw frame export). */
  overlays?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Scratch canvas                                                             */
/* -------------------------------------------------------------------------- */

let scratch: OffscreenCanvas | HTMLCanvasElement | null = null;

/** Reusable offscreen surface for tinted ghosts — avoids per-frame allocation. */
function getScratch(width: number, height: number): { canvas: typeof scratch; ctx: Ctx2D } | null {
  if (!scratch || scratch.width !== width || scratch.height !== height) {
    if (typeof OffscreenCanvas !== 'undefined') {
      scratch = new OffscreenCanvas(width, height);
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      scratch = canvas;
    }
  }

  const ctx = scratch.getContext('2d') as Ctx2D | null;
  if (!ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { canvas: scratch, ctx };
}

/* -------------------------------------------------------------------------- */
/* Effects                                                                    */
/* -------------------------------------------------------------------------- */

interface EffectState {
  alpha: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  blur: number;
  /** White flash overlay strength, 0–1. */
  flash: number;
  /** Cross-fade weight for the previous frame, 0–1. */
  crossfade: number;
  /** Extra rotation in degrees, added on top of the frame's own rotation. */
  rotation: number;
}

const NEUTRAL_EFFECT: EffectState = {
  alpha: 1,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  blur: 0,
  flash: 0,
  crossfade: 0,
  rotation: 0,
};

function directionVector(direction: Frame['effect']['direction']): [number, number] {
  switch (direction) {
    case 'left':
      return [-1, 0];
    case 'right':
      return [1, 0];
    case 'up':
      return [0, -1];
    case 'down':
      return [0, 1];
    default:
      return [0, 0];
  }
}

/**
 * Turns a frame's effect settings plus its playback progress into concrete
 * draw-time modifiers. Deterministic — the same progress always yields the same
 * result, so exports match the preview frame for frame.
 */
export function computeEffect(frame: Frame, progress: number): EffectState {
  const { type, intensity, direction } = frame.effect;
  if (type === 'none') return NEUTRAL_EFFECT;

  const t = clamp(progress, 0, 1);
  const amount = clamp(intensity, 0, 100) / 100;
  const state: EffectState = { ...NEUTRAL_EFFECT };
  const [dx, dy] = directionVector(direction);

  switch (type) {
    case 'fade': {
      // Ramp up over the first third of the frame.
      state.alpha = easing.easeOut(clamp(t / 0.34, 0, 1));
      break;
    }
    case 'crossfade': {
      const mix = clamp(t / 0.4, 0, 1);
      state.crossfade = 1 - easing.easeInOut(mix);
      break;
    }
    case 'zoom': {
      state.scale = lerp(1, 1 + amount * 0.35, easing.easeInOut(t));
      break;
    }
    case 'pan': {
      const travel = amount * 0.18;
      state.offsetX = lerp(-dx * travel, dx * travel, easing.easeInOut(t));
      state.offsetY = lerp(-dy * travel, dy * travel, easing.easeInOut(t));
      // Pan needs headroom, otherwise the edges reveal the background.
      state.scale = 1 + travel * 2;
      break;
    }
    case 'kenburns': {
      const travel = amount * 0.12;
      state.scale = lerp(1 + travel * 2, 1 + amount * 0.3 + travel * 2, t);
      state.offsetX = lerp(-dx * travel, dx * travel, easing.easeInOut(t));
      state.offsetY = lerp(-dy * travel, dy * travel, easing.easeInOut(t));
      break;
    }
    case 'flash': {
      state.flash = amount * Math.max(0, 1 - t / 0.25);
      break;
    }
    case 'shake': {
      // Two out-of-phase sine waves read as handheld jitter without randomness.
      const amp = amount * 0.02;
      state.offsetX = Math.sin(t * Math.PI * 12) * amp;
      state.offsetY = Math.cos(t * Math.PI * 9.5) * amp * 0.7;
      break;
    }
    case 'blur': {
      state.blur = amount * 24 * (1 - easing.easeOut(clamp(t / 0.5, 0, 1)));
      break;
    }
    case 'bounce': {
      // Springs in from small with a single overshoot, fading in quickly.
      state.alpha = clamp(t / 0.18, 0, 1);
      const p = clamp(t / 0.55, 0, 1);
      const start = 1 - 0.6 * amount;
      state.scale = lerp(start, 1, easing.backOut(p));
      break;
    }
    case 'spin': {
      // Rotates and scales into place; Direction picks the spin sense.
      const p = easing.easeOut(clamp(t / 0.7, 0, 1));
      state.alpha = clamp(t / 0.3, 0, 1);
      state.scale = lerp(0.5, 1, p);
      const turns = 0.5 + amount;
      const sense = dx < 0 || dy < 0 ? -1 : 1;
      state.rotation = (1 - p) * 360 * turns * sense;
      break;
    }
    case 'pulse': {
      // Rhythmic breathing zoom across the whole frame.
      state.scale = 1 + Math.sin(t * Math.PI * 4) * 0.05 * amount;
      break;
    }
    case 'slide': {
      const e = easing.easeOut(clamp(t / 0.6, 0, 1));
      const travel = 0.15 + amount * 0.6;
      state.offsetX = -dx * travel * (1 - e);
      state.offsetY = -dy * travel * (1 - e);
      state.alpha = clamp(t / 0.25, 0, 1);
      // Slight headroom so the incoming edge doesn't bare the background.
      state.scale = 1 + travel * (1 - e) * 0.5;
      break;
    }
    case 'wobble': {
      // Side-to-side tilt that decays to rest.
      const decay = 1 - easing.easeOut(clamp(t / 0.85, 0, 1));
      state.rotation = Math.sin(t * Math.PI * 6) * 9 * amount * decay;
      break;
    }
    case 'float': {
      // Gentle vertical drift with a barely-there breathe.
      state.offsetY = Math.sin(t * Math.PI * 2) * 0.035 * amount;
      state.scale = 1 + Math.sin(t * Math.PI * 2) * 0.01 * amount;
      break;
    }
    default:
      break;
  }

  return state;
}

/* -------------------------------------------------------------------------- */
/* Frame drawing                                                              */
/* -------------------------------------------------------------------------- */

function buildFilterString(frame: Frame, extraBlur: number, scale: number): string {
  const { brightness, contrast, saturation, blur, grayscale, sepia } = frame.filters;
  const parts: string[] = [];

  if (brightness !== 100) parts.push(`brightness(${brightness}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast}%)`);
  if (saturation !== 100) parts.push(`saturate(${saturation}%)`);
  if (grayscale > 0) parts.push(`grayscale(${grayscale}%)`);
  if (sepia > 0) parts.push(`sepia(${sepia}%)`);

  const totalBlur = blur + extraBlur;
  if (totalBlur > 0) parts.push(`blur(${(totalBlur * scale).toFixed(2)}px)`);

  return parts.length ? parts.join(' ') : 'none';
}

/** Contain/cover fit of a source rect into the canvas. */
function fitRect(
  sourceWidth: number,
  sourceHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  fit: ProjectSettings['fit'],
): { width: number; height: number } {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: canvasWidth, height: canvasHeight };
  }

  const sourceRatio = sourceWidth / sourceHeight;
  const canvasRatio = canvasWidth / canvasHeight;
  const useWidth = fit === 'contain' ? sourceRatio > canvasRatio : sourceRatio < canvasRatio;

  return useWidth
    ? { width: canvasWidth, height: canvasWidth / sourceRatio }
    : { width: canvasHeight * sourceRatio, height: canvasHeight };
}

function roundedRectPath(
  ctx: Ctx2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2);
  ctx.beginPath();

  if (r <= 0) {
    ctx.rect(x, y, width, height);
    return;
  }

  // `roundRect` is widely available but still worth guarding for older engines.
  const path = ctx as Path2D & Ctx2D;
  if (typeof path.roundRect === 'function') {
    path.roundRect(x, y, width, height, r);
    return;
  }

  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export interface DrawFrameOptions {
  width: number;
  height: number;
  /** canvasWidth / projectWidth — scales every px-based parameter. */
  scale: number;
  fit: ProjectSettings['fit'];
  /** Skip effects (used for raw frame exports). */
  applyEffects: boolean;
}

/** Draws one frame layer (image or blank fill) into `ctx`. */
export function drawFrameLayer(ctx: Ctx2D, layer: FrameLayer, options: DrawFrameOptions): void {
  const { frame, bitmap } = layer;
  const { width, height, scale, fit } = options;
  if (frame.hidden) return;

  const effect = options.applyEffects ? computeEffect(frame, layer.progress) : NEUTRAL_EFFECT;
  const alpha = (frame.filters.opacity / 100) * effect.alpha * (layer.alpha ?? 1);
  if (alpha <= 0.001) return;

  // ---- source rectangle (crop) ------------------------------------------
  const crop = frame.transform.crop;
  const intrinsic = intrinsicSize(bitmap, width, height);
  const intrinsicW = intrinsic.width;
  const intrinsicH = intrinsic.height;
  const sx = crop ? crop.x * intrinsicW : 0;
  const sy = crop ? crop.y * intrinsicH : 0;
  const sw = crop ? crop.width * intrinsicW : intrinsicW;
  const sh = crop ? crop.height * intrinsicH : intrinsicH;

  // ---- destination geometry ---------------------------------------------
  const base = bitmap
    ? fitRect(sw, sh, width, height, fit)
    : { width: width * 0.999, height: height * 0.999 };

  const totalScale = frame.transform.scale * effect.scale;
  const drawWidth = base.width * totalScale;
  const drawHeight = base.height * totalScale;

  const centerX = width / 2 + (frame.transform.offsetX + effect.offsetX) * width;
  const centerY = height / 2 + (frame.transform.offsetY + effect.offsetY) * height;

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.filter = buildFilterString(frame, options.applyEffects ? effect.blur : 0, scale);
  ctx.translate(centerX, centerY);
  ctx.rotate(((frame.transform.rotation + effect.rotation) * Math.PI) / 180);
  ctx.scale(frame.transform.flipH ? -1 : 1, frame.transform.flipV ? -1 : 1);

  const minSide = Math.min(width, height);
  const radius = (frame.border.radius / 100) * minSide;
  const left = -drawWidth / 2;
  const top = -drawHeight / 2;

  if (frame.shadow.enabled) {
    ctx.shadowBlur = (frame.shadow.blur / 100) * minSide;
    ctx.shadowColor = frame.shadow.color;
    ctx.shadowOffsetX = (frame.shadow.offsetX / 100) * minSide;
    ctx.shadowOffsetY = (frame.shadow.offsetY / 100) * minSide;
  }

  ctx.save();
  if (radius > 0) {
    roundedRectPath(ctx, left, top, drawWidth, drawHeight, radius);
    ctx.clip();
  }

  if (bitmap) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, sw, sh, left, top, drawWidth, drawHeight);
  } else {
    ctx.fillStyle = frame.blankColor;
    ctx.fillRect(left, top, drawWidth, drawHeight);
  }
  ctx.restore();

  if (frame.border.enabled && frame.border.width > 0) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.filter = 'none';
    ctx.lineWidth = (frame.border.width / 100) * minSide;
    ctx.strokeStyle = frame.border.color;
    roundedRectPath(
      ctx,
      left + ctx.lineWidth / 2,
      top + ctx.lineWidth / 2,
      drawWidth - ctx.lineWidth,
      drawHeight - ctx.lineWidth,
      Math.max(0, radius - ctx.lineWidth / 2),
    );
    ctx.stroke();
  }

  ctx.restore();

  // ---- flash overlay -----------------------------------------------------
  if (options.applyEffects && effect.flash > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(effect.flash, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

/** Draws a ghost frame, optionally tinted, through the scratch canvas. */
function drawGhost(ctx: Ctx2D, layer: FrameLayer, options: DrawFrameOptions): void {
  if (!layer.tint) {
    drawFrameLayer(ctx, layer, options);
    return;
  }

  const surface = getScratch(options.width, options.height);
  if (!surface) {
    drawFrameLayer(ctx, layer, options);
    return;
  }

  drawFrameLayer(surface.ctx, { ...layer, alpha: 1 }, options);
  surface.ctx.globalCompositeOperation = 'source-in';
  surface.ctx.fillStyle = layer.tint === 'red' ? '#ff4d4d' : '#4da3ff';
  surface.ctx.fillRect(0, 0, options.width, options.height);
  surface.ctx.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.globalAlpha = clamp(layer.alpha ?? 1, 0, 1);
  ctx.drawImage(surface.canvas as CanvasImageSource, 0, 0);
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Text                                                                       */
/* -------------------------------------------------------------------------- */

interface TextAnimationState {
  alpha: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  /** 0–1 fraction of the string to reveal (typewriter). */
  reveal: number;
}

export function computeTextAnimation(layer: TextLayer, progress: number): TextAnimationState {
  const t = clamp(progress, 0, 1);
  const state: TextAnimationState = { alpha: 1, scale: 1, offsetX: 0, offsetY: 0, reveal: 1 };

  switch (layer.animation) {
    case 'fade':
      state.alpha = easing.easeOut(t);
      break;
    case 'slide-left':
      state.alpha = easing.easeOut(t);
      state.offsetX = lerp(0.25, 0, easing.easeOut(t));
      break;
    case 'slide-right':
      state.alpha = easing.easeOut(t);
      state.offsetX = lerp(-0.25, 0, easing.easeOut(t));
      break;
    case 'zoom':
      state.alpha = easing.easeOut(t);
      state.scale = lerp(0.6, 1, easing.easeOut(t));
      break;
    case 'pop':
      state.alpha = clamp(t * 3, 0, 1);
      state.scale = lerp(0.4, 1, easing.backOut(t));
      break;
    case 'typewriter':
      state.reveal = t;
      break;
    case 'none':
    default:
      break;
  }

  return state;
}

function fontString(layer: TextLayer, scale: number): string {
  const weight = layer.bold ? '700' : '400';
  const style = layer.italic ? 'italic' : 'normal';
  return `${style} ${weight} ${(layer.fontSize * scale).toFixed(1)}px ${layer.fontFamily}`;
}

/** Draws a single text layer with its entrance animation applied. */
export function drawTextLayer(
  ctx: Ctx2D,
  item: TextRenderItem,
  options: { width: number; height: number; scale: number },
): void {
  const { layer } = item;
  if (!layer.visible || !layer.content.trim()) return;

  const anim = computeTextAnimation(layer, item.progress);
  const alpha = (layer.opacity / 100) * anim.alpha;
  if (alpha <= 0.001) return;

  const { width, height, scale } = options;
  const lines = layer.content.split('\n');
  const visibleText =
    anim.reveal >= 1
      ? lines
      : revealLines(lines, anim.reveal);

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate((layer.x + anim.offsetX) * width, (layer.y + anim.offsetY) * height);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.scale(anim.scale, anim.scale);

  ctx.font = fontString(layer, scale);
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';

  const lineHeight = layer.fontSize * scale * 1.22;
  const totalHeight = lineHeight * visibleText.length;
  const startY = -totalHeight / 2 + lineHeight / 2;

  if (layer.backgroundEnabled) {
    const padding = layer.backgroundPadding * scale;
    const widest = visibleText.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
    const boxWidth = widest + padding * 2;
    const boxHeight = totalHeight + padding * 2;
    const boxX =
      layer.align === 'center' ? -boxWidth / 2 : layer.align === 'right' ? -boxWidth : 0;

    ctx.fillStyle = layer.backgroundColor;
    roundedRectPath(ctx, boxX, -boxHeight / 2, boxWidth, boxHeight, padding * 0.4);
    ctx.fill();
  }

  ctx.fillStyle = layer.color;
  visibleText.forEach((line, index) => {
    const y = startY + index * lineHeight;
    ctx.fillText(line, 0, y);

    if (layer.underline && line) {
      const metrics = ctx.measureText(line);
      const lineWidth = metrics.width;
      const x =
        layer.align === 'center' ? -lineWidth / 2 : layer.align === 'right' ? -lineWidth : 0;
      const thickness = Math.max(1, layer.fontSize * scale * 0.06);
      ctx.fillRect(x, y + layer.fontSize * scale * 0.42, lineWidth, thickness);
    }
  });

  ctx.restore();
}

/** Typewriter helper: reveals characters across the whole (multi-line) string. */
function revealLines(lines: string[], reveal: number): string[] {
  const total = lines.reduce((sum, line) => sum + line.length, 0);
  let budget = Math.round(total * clamp(reveal, 0, 1));
  const out: string[] = [];

  for (const line of lines) {
    if (budget <= 0) break;
    out.push(line.slice(0, budget));
    budget -= line.length;
  }

  return out.length ? out : [''];
}

/* -------------------------------------------------------------------------- */
/* Watermark                                                                  */
/* -------------------------------------------------------------------------- */

function watermarkAnchor(
  position: WatermarkSettings['position'],
  width: number,
  height: number,
  margin: number,
): { x: number; y: number; align: CanvasTextAlign; baseline: CanvasTextBaseline } {
  switch (position) {
    case 'top-left':
      return { x: margin, y: margin, align: 'left', baseline: 'top' };
    case 'top-right':
      return { x: width - margin, y: margin, align: 'right', baseline: 'top' };
    case 'bottom-left':
      return { x: margin, y: height - margin, align: 'left', baseline: 'bottom' };
    case 'center':
      return { x: width / 2, y: height / 2, align: 'center', baseline: 'middle' };
    case 'bottom-right':
    default:
      return { x: width - margin, y: height - margin, align: 'right', baseline: 'bottom' };
  }
}

export function drawWatermark(
  ctx: Ctx2D,
  watermark: WatermarkSettings,
  bitmap: ImageBitmap | null,
  options: { width: number; height: number },
): void {
  if (!watermark.enabled) return;

  const { width, height } = options;
  const margin = Math.min(width, height) * 0.03;
  const anchor = watermarkAnchor(watermark.position, width, height, margin);

  ctx.save();
  ctx.globalAlpha = clamp(watermark.opacity / 100, 0, 1);

  if (bitmap) {
    const targetWidth = (watermark.size / 100) * width;
    const targetHeight = (targetWidth / bitmap.width) * bitmap.height;
    const x =
      anchor.align === 'right'
        ? anchor.x - targetWidth
        : anchor.align === 'center'
          ? anchor.x - targetWidth / 2
          : anchor.x;
    const y =
      anchor.baseline === 'bottom'
        ? anchor.y - targetHeight
        : anchor.baseline === 'middle'
          ? anchor.y - targetHeight / 2
          : anchor.y;
    ctx.drawImage(bitmap, x, y, targetWidth, targetHeight);
  } else if (watermark.text) {
    const fontSize = (watermark.size / 100) * width * 0.22;
    ctx.font = `600 ${fontSize.toFixed(1)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = anchor.align;
    ctx.textBaseline = anchor.baseline;
    ctx.fillStyle = watermark.color;
    ctx.shadowColor = hexToRgba('#000000', 0.4);
    ctx.shadowBlur = fontSize * 0.25;
    ctx.fillText(watermark.text, anchor.x, anchor.y);
  }

  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Scene                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Renders a complete scene into `ctx`, sized `width` × `height`.
 * Draw order: background → previous (cross-fade) → current → onion-skin ghosts
 * → texts → watermark.
 */
export function renderScene(ctx: Ctx2D, width: number, height: number, scene: RenderScene): void {
  const { settings } = scene;
  const scale = width / settings.width;
  const overlays = scene.overlays !== false;

  const frameOptions: DrawFrameOptions = {
    width,
    height,
    scale,
    fit: settings.fit,
    applyEffects: overlays,
  };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = settings.background;
  ctx.fillRect(0, 0, width, height);

  if (scene.current) {
    // Cross-fade holds the outgoing frame underneath while the new one ramps in.
    const effect = overlays ? computeEffect(scene.current.frame, scene.current.progress) : null;
    if (effect && effect.crossfade > 0 && scene.previous) {
      drawFrameLayer(
        ctx,
        { ...scene.previous, progress: 1, alpha: effect.crossfade },
        { ...frameOptions, applyEffects: false },
      );
      drawFrameLayer(
        ctx,
        { ...scene.current, alpha: (scene.current.alpha ?? 1) * (1 - effect.crossfade) },
        frameOptions,
      );
    } else {
      drawFrameLayer(ctx, scene.current, frameOptions);
    }
  }

  // Ghosts composite *over* the current frame. Stop-motion source images are
  // opaque photographs, so drawing them underneath would hide them completely —
  // the animator needs to see the previous pose blended with the current one.
  for (const ghost of scene.ghosts ?? []) {
    drawGhost(ctx, ghost, frameOptions);
  }

  if (overlays) {
    for (const text of scene.texts ?? []) {
      drawTextLayer(ctx, text, { width, height, scale });
    }
    drawWatermark(ctx, settings.watermark, scene.watermarkBitmap ?? null, { width, height });
  }
}
