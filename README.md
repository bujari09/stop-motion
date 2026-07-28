# Stop Motion Studio

A browser-based stop motion editor. Import a ZIP of frames, time them, grade them, add
titles and audio, then export MP4, GIF or a PNG sequence — **entirely on your device**.
There is no backend, no upload and no account: every pixel is decoded, rendered and
encoded in the browser.

```bash
npm install
npm run dev      # http://localhost:5173
```

---

## Features

**Import** — ZIP archives (up to 60 images), or loose files dropped anywhere in the
window. Entries are sorted naturally, so `frame2.jpg` lands before `frame10.jpg`; PNG,
JPG, JPEG and WebP are supported and anything else is reported as skipped. Progress is
shown while extracting.

**Timeline** — virtualised strip of frame cards with thumbnail, number and duration.
Click, ⌘/Ctrl-click and shift-click to select; drag (including multi-selection) to
reorder; right-click for duplicate / copy / cut / insert blank / hide / reset / delete.
Reverse, shuffle, zoom, search by name or note, and snap durations to whole frames.

**Preview** — play, pause, stop, step, loop, speeds 0.25×–4×, frame rates 5–30 fps, and a
fullscreen mode. The player and the exporter share one renderer, so the preview is an
exact proxy of the output.

**Frame editing** — rotate, flip H/V, crop, scale, position, brightness, contrast,
saturation, opacity, blur, grayscale, sepia, border and drop shadow, with undo, redo and
reset. Edits apply to the whole selection at once.

**Text** — unlimited layers with font, size, bold/italic/underline, colour, background
box, opacity, rotation, placement, frame range, and entrance animations (fade, slide
left/right, zoom, pop, typewriter).

**Audio** — MP3, WAV and OGG tracks with trim, offset, volume, fade in/out, loop, mute,
replace and preview. Playback follows the playhead, and tracks are mixed into MP4 exports
with the same settings applied.

**Effects** — per frame: fade, cross fade, zoom, pan, Ken Burns, flash, shake and blur
transition, each with intensity and direction.

**Onion skin** — 1–3 previous and 0–3 following frames blended over the current one, with
an opacity slider and optional red/blue tinting.

**Project management** — save as a self-contained `.smproj.json` or as a ZIP
(`project.json` + `assets/`), open either back, autosave to localStorage with binaries in
IndexedDB, and a recent-projects list.

**Export** — MP4 (H.264 + AAC), GIF (two-pass palette), a ZIP frame pack, or a PNG
sequence. Choose 720p / 1080p / 4K / project size, frame rate, quality and file name, with
live progress and cancellation. Presets cover the common cases.

**Extras** — dark and light themes, toast notifications, a status bar, watermarking,
frame notes, keyboard-accessible controls, and a shortcut reference (press `?`).

---

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` / `→` | Previous / next frame |
| `Home` / `End` | First / last frame |
| `Del` | Delete selected frames |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | Copy / cut / paste frames |
| `Ctrl+D` | Duplicate · `Ctrl+A` select all |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+S` / `Ctrl+O` | Save / open project |
| `Ctrl+I` / `Ctrl+E` | Import ZIP / export |
| `B` · `L` · `O` · `F` · `?` | Blank frame · loop · onion skin · fullscreen · shortcuts |

Shortcuts stand down while you are typing in a field or a dialog is open.

---

## Architecture

```
src/
  components/   ui/ (primitives) · layout/ · preview/ · timeline/ · panels/ · modals/
  pages/        EditorPage, NotFoundPage
  hooks/        playback, frame commands, project actions, shortcuts, autosave, drop zone…
  store/        projectStore (document + undo/redo) · uiStore (ephemeral) · playhead
  services/     renderer · scene · exportService · ffmpeg · zipImport · projectIO ·
                assetStore · thumbnails · audioEngine · idb
  types/        domain model
  utils/        pure helpers (math, arrays, colour, files, formatting, factories)
  styles/       Tailwind theme + base layer
```

Four decisions shape the rest of the code:

**One renderer for preview and export.** `services/renderer.ts` draws a scene into any 2D
context, and `services/scene.ts` builds that scene from the document plus a playhead
position. The player and the encoder differ only in canvas size and in how they resolve
bitmaps, which is what makes "what you see is what you render" true rather than
aspirational. Every pixel-based parameter is expressed against the project resolution and
multiplied by a scale factor, so a 4K export matches a 480px preview.

**The playhead is not React state.** It moves at 60 Hz, so it lives in a mutable object
(`store/playhead.ts`) written by a single `requestAnimationFrame` loop and read by the
canvas. Only frame *changes* — a few per second — are mirrored into Zustand. The playback
engine is mounted exactly once by the editor page; everything else uses the transport
commands.

**Two tiers of image cache.** 60 4K frames decoded at full resolution would be gigabytes
of RGBA. `assetStore` keeps an LRU of downscaled preview bitmaps for playback, and decodes
full-resolution images only during export, one at a time. Timeline thumbnails are
generated once per *asset* and per-frame adjustments are applied in CSS, so duplicating a
frame or nudging its brightness never costs a decode.

**Video exports sample the timeline.** Rather than emitting one image per source frame,
MP4/GIF/PNG-sequence exports sample at the target frame rate. That is what lets in-frame
motion — Ken Burns, shake, cross-fades, typewriter text — actually animate, and it keeps
audio in sync because sample *N* is always at *N*/fps seconds. Frame-pack exports do the
opposite and emit exactly one image per frame.

Undo/redo is snapshot based: a document is a few hundred kilobytes of plain objects
(binaries live elsewhere), so cloning it is cheaper and far safer than inverse patches, and
every action is undoable for free. Rapid edits such as slider drags share a history key and
collapse into one step.

---

## FFmpeg.wasm

Encoding uses the single-threaded ffmpeg core, which needs no `SharedArrayBuffer` and
therefore no cross-origin isolation headers — the app deploys to any static host.

`npm run setup:ffmpeg` (run automatically by `dev` and `build`) copies the core from
`node_modules` into `public/ffmpeg/`, so it is served from your own origin and works
offline. Those files are gitignored; if they are missing at runtime the loader falls back
to the public CDN. The ESM build is required: `@ffmpeg/ffmpeg` spawns a module worker,
where `importScripts` does not exist.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with HMR |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | Oxlint |
| `npm run typecheck` | TypeScript only |
| `npm run setup:ffmpeg` | Refresh the local ffmpeg core |

## Browser support

Needs a current Chromium, Firefox or Safari: `ImageBitmap`, `OffscreenCanvas`,
`canvas.filter`, IndexedDB and WebAssembly are all used. H.264 playback of exported MP4s
depends on the player, not the app — some open-source Chromium builds ship without it,
though the files themselves are standard High@3.1.

## Limits

ZIP import is capped at 60 images by design (`MAX_FRAMES`). 4K exports of long sequences
are memory hungry, since every rendered sample passes through the wasm filesystem before
encoding. Autosave keeps one document in localStorage plus its binaries in IndexedDB;
clearing site data clears both.
