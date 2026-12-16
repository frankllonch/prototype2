#!/usr/bin/env node
/**
 * The site showcase. By default a one-minute film of the site's effects, each one big in the
 * frame and flowing into the next, the ball cursor leading (film.mjs). With --tour, the ball
 * walks the real site page by page instead (scenes.mjs).
 *
 *   node showcase/run.mjs                  watch it play in a browser window
 *   node showcase/run.mjs --record         record it too (showcase/out/showcase-reel.mp4)
 *   node showcase/run.mjs --format wide    16:9 computer screen instead of the 9:16 reel
 *   node showcase/run.mjs --only artwork   play one scene (see scenes.mjs for the names)
 *   node showcase/run.mjs --pace 1.2       everything 20% slower
 *   node showcase/run.mjs --loop           play it over and over (watching only)
 *
 * It serves the site's built dist/ itself (port 4400), so localhost:4321 can keep running.
 */
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './lib/server.mjs';
import { Hand } from './lib/hand.mjs';
import { startRecording, encode } from './lib/recorder.mjs';


const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };

/** Viewport (CSS pixels, at least 900 wide so the site shows its computer layout) and output size. */
const FORMATS = {
  reel: { viewport: { width: 900, height: 1600 }, scale: 1.2, out: { width: 1080, height: 1920 } },
  wide: { viewport: { width: 1600, height: 900 }, scale: 1.2, out: { width: 1920, height: 1080 } },
  square: { viewport: { width: 1000, height: 1000 }, scale: 1.08, out: { width: 1080, height: 1080 } },
};

const format = FORMATS[option('format', 'reel')] ?? FORMATS.reel;
const record = flag('record');
const headless = flag('headless') || (record && !flag('show'));
const dist = path.resolve(option('dist', path.join(here, '..', 'dist')));
const port = Number(option('port', 4400));
const only = option('only', null);
const pace = Number(option('pace', 1));
const out = path.resolve(option('out', path.join(here, 'out', `showcase-${option('format', 'reel')}.mp4`)));

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error(`No built site at ${dist}. Run npm run build first, or pass --dist <folder>.`);
  process.exit(1);
}

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('Playwright is missing. Install it once: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

const server = await serve({ dist, pages: path.join(here, 'pages'), port });
const origin = `http://127.0.0.1:${port}`;

/** The Chrome on this computer when there is one (smoother video playback), else Playwright's. */
async function launch() {
  const opts = { headless, args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--disable-features=OverlayScrollbar'] };
  if (process.env.CHROME_PATH) return chromium.launch({ ...opts, executablePath: process.env.CHROME_PATH });
  try { return await chromium.launch({ ...opts, channel: 'chrome' }); } catch { /* fall through */ }
  return chromium.launch(opts);
}

const browser = await launch();
const context = await browser.newContext({
  viewport: format.viewport,
  deviceScaleFactor: format.scale,
  // A mouse, so the site gives the ball (and everything that hangs on hover).
  hasTouch: false, isMobile: false,
});
const page = await context.newPage();
page.on('pageerror', (e) => console.warn('  page error:', e.message));

const hand = new Hand(page, { pace });
const go = async (p, { wait = 'load' } = {}) => { await page.goto(origin + p, { waitUntil: wait }); };
const tools = { page, hand, origin, go, format, wait: (ms) => hand.wait(ms) };

const { SCENES } = await import(flag('tour') ? './scenes.mjs' : './film.mjs');
const scenes = only ? SCENES.filter((s) => only.split(',').includes(s.name)) : SCENES;
let recording = null;
// --loop (watching only): play it again and again, from a fresh page each time.
const loops = flag('loop') && !record ? Infinity : 1;
try {
  for (let round = 0; round < loops; round++) {
    for (const [i, scene] of scenes.entries()) {
      const began = Date.now();
      console.log(`▸ ${scene.name}`);
      // Scenes that start a page of their own load it, and get ready, before the film rolls.
      if (i === 0 && scene.start) await go(scene.start);
      if (i === 0 && scene.prepare) await scene.prepare(tools);
      if (i === 0 && record) {
        await page.waitForTimeout(300);
        recording = await startRecording(page, { dir: path.join(here, 'out', 'frames'), ...format.out });
      }
      await scene.play(tools, { first: i === 0 });
      console.log(`  ${((Date.now() - began) / 1000).toFixed(1)} s`);
    }
  }
} finally {
  if (recording) {
    const frames = await recording.stop();
    console.log(`Encoding ${frames.length} frames…`);
    await encode(frames, { dir: path.join(here, 'out', 'frames'), out, ...format.out });
    console.log(`Saved ${out}`);
  }
  if (!flag('keep-open') || headless) { await browser.close(); server.close(); }
}
