/**
 * Copies the single-threaded ffmpeg.wasm core out of node_modules into `public/ffmpeg`
 * so the app can serve it from its own origin.
 *
 * The ESM build is the one we want: @ffmpeg/ffmpeg spawns its worker with
 * `type: "module"`, where `importScripts` does not exist, so the worker falls
 * back to `import(coreURL)` — which only works with an ES module core.
 *
 * Serving the core locally means:
 *   - no CDN round-trip (or CDN outage) at export time,
 *   - the app keeps working fully offline,
 *   - no cross-origin isolation headers are required (the ST core has no SharedArrayBuffer).
 *
 * The copied files are gitignored; run `npm run setup:ffmpeg` (or any dev/build script,
 * which calls this automatically) to regenerate them. If they are missing at runtime the
 * export service transparently falls back to the public CDN.
 */
import { cp, mkdir, access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const OUT_DIR = path.resolve(import.meta.dirname, '..', 'public', 'ffmpeg');
const FILES = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

async function main() {
  let esmDir;
  try {
    // The package only exports its entry points, so resolve the core itself
    // (a bare `@ffmpeg/core/package.json` resolve is blocked by its "exports").
    // `require.resolve` gives the UMD build; the ESM build sits next to it.
    esmDir = path.resolve(path.dirname(require.resolve('@ffmpeg/core')), '..', 'esm');
  } catch {
    console.warn('[ffmpeg] @ffmpeg/core is not installed — the app will fall back to the CDN.');
    return;
  }
  await mkdir(OUT_DIR, { recursive: true });

  for (const file of FILES) {
    const src = path.join(esmDir, file);
    try {
      await access(src);
    } catch {
      console.warn(`[ffmpeg] missing ${src} — skipping.`);
      continue;
    }
    await cp(src, path.join(OUT_DIR, file));
  }
  console.log(`[ffmpeg] core copied to ${path.relative(process.cwd(), OUT_DIR)}`);
}

main().catch((error) => {
  // Never fail the build because of the optional local core.
  console.warn('[ffmpeg] core copy failed:', error);
});
