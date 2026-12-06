// Runs by itself, with no input: times every frame of the opening and of choosing a year, under a few variants.
(() => {
  // The page's own work per frame, in ms: every animation-frame callback is timed.
  const raf = window.requestAnimationFrame.bind(window);
  window.__script = 0;
  window.requestAnimationFrame = (fn) => raf((t) => { const a = performance.now(); try { fn(t); } finally { window.__script += performance.now() - a; } });
  window.__raf = raf;
})();
(async () => {
  const q = new URLSearchParams(location.search);
  if (!q.has('selftest')) return;
  const raf = window.__raf;
  const root = document.documentElement;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  await new Promise((r) => (document.readyState === 'complete' ? r() : window.addEventListener('load', r)));
  const note = document.createElement('div');
  note.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;font:12px/1.3 monospace;background:#fff;color:#000;padding:4px 6px;border:1px solid #000;pointer-events:none';
  document.body.append(note);
  const say = (s) => { note.textContent = 'self-test: ' + s; };
  const style = document.createElement('style');
  document.head.append(style);
  const imgs = () => [...document.querySelectorAll('[data-stack] .tile img')];
  const YEARS = {
    built: '',
    'no-own-layer': '.tile.is-dimmed{will-change:auto!important}',
  };
  const OPENINGS = {
    built: {},
    'decoded-first': { before: () => Promise.race([Promise.all(imgs().map((i) => i.decode().catch(() => undefined))), sleep(4000)]) },
    'always-layered': { css: '.grid[data-stack] .tile picture,.grid[data-stack] .tile img{will-change:transform!important}' },
    'one-layer-each': { css: '.grid.is-webkit.is-layered .tile:not(.is-away) img{will-change:auto!important}' },
    'no-layers': { css: '.grid.is-layered .tile:not(.is-away) picture,.grid.is-webkit.is-layered .tile:not(.is-away) img{will-change:auto!important}' },
    'no-contain': { css: '.grid.is-stacked .tile picture{contain:none!important}' },
    'no-blend-no-cursor': { css: '*{mix-blend-mode:normal!important}.ball,.cursor{display:none!important}' },
    'built-again': {},
  };
  let frames = null;
  const tick = (t) => { if (frames) frames.push([performance.now(), Math.round(scrollY), window.__script, root.classList.contains('stack-pinned') ? 1 : 0]); raf(tick); };
  raf(tick);
  const record = async (ms, act, trace) => {
    await new Promise((r) => raf(r));
    window.__script = 0;
    frames = [];
    const y0 = scrollY;
    const t0 = performance.now();
    act();
    const sync = performance.now() - t0;
    await sleep(ms);
    const f = frames; frames = null;
    const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
    const d = [...gaps].sort((a, b) => a - b);
    const at = (p) => d.length ? +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(1) : null;
    const base = at(0.5) ?? 16.7;
    const out = { frames: f.length, fps: +(1000 * d.length / (f.at(-1)[0] - f[0][0])).toFixed(1), median: at(0.5), p90: at(0.9), worst: at(1),
      slow: gaps.filter((x) => x > base * 1.5).length, lost: Math.round(gaps.reduce((s, x) => s + Math.max(0, x - base * 1.5), 0)), sync: +sync.toFixed(1), script: Math.round(f.at(-1)[2]), moved: Math.round(scrollY - y0) };
    // Each frame: ms since the start, ms since the frame before, scroll, the page's own work in that frame, pinned.
    if (trace) out.trace = f.slice(1).map((x, i) => [Math.round(x[0] - f[0][0]), Math.round(x[0] - f[i][0]), x[1], Math.round(x[2] - f[i][2]), x[3]].join(' ')).join('|');
    return out;
  };
  say('waiting for the paintings');
  while (root.classList.contains('stack-loading') || !root.classList.contains('stack-running') && !root.classList.contains('stack-settled')) await sleep(100);
  await sleep(4800);
  const out = { ua: navigator.userAgent, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, visible: document.visibilityState, tiles: document.querySelectorAll('.tile').length, run: q.get('run'),
    layered: getComputedStyle(document.querySelector('.tile')).transitionProperty, hasFix: [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => /is-dimmed/.test(r.selectorText ?? '') && /will-change/.test(r.cssText)); } catch { return false; } }) };
  const cue = document.querySelector('.scroll-cue, [data-scroll-cue]');
  const scripted = (by, ms) => () => { const a = scrollY, t0 = performance.now(); const step = () => { const t = Math.min(1, (performance.now() - t0) / ms); window.scrollTo(0, a + by * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))); if (t < 1) raf(step); }; raf(step); };
  const settle = async () => { for (let i = 0; i < 80 && !root.classList.contains('stack-settled'); i++) { window.scrollTo(0, root.scrollHeight); await sleep(100); } };
  const down = () => { if (cue) cue.click(); else scripted(innerHeight * 1.46 + 8, 1300)(); };
  out.openings = {};
  for (const [name, v] of Object.entries(OPENINGS)) {
    say('the opening, ' + name);
    style.textContent = v.css ?? '';
    await sleep(300);
    const o = {};
    o.down = await record(2600, down, name === 'built');
    await settle();
    await sleep(1600);
    if (v.before) await v.before();
    o.up = await record(2400, scripted(-scrollY, 1200), name === 'built' || name === 'built-again');
    await sleep(500);
    out.openings[name] = o;
  }
  style.textContent = '';
  await sleep(300);
  // From deep in the gallery up to the top, in one go.
  say('from deep in the gallery');
  down(); await sleep(2600); await settle();
  window.scrollTo(0, 3600); await sleep(1200);
  out.upFromDeep = await record(2800, scripted(-3600, 1500), true);
  await sleep(500);
  down(); await sleep(2600); await settle();
  out.settled = root.classList.contains('stack-settled');
  const year = (y) => document.querySelector(`[data-years] .year[data-year="${y}"]`);
  const years = [...document.querySelectorAll('[data-years] .year')].map((l) => l.dataset.year);
  const far = years.includes('2019') ? '2019' : years.at(-2);
  const near = years.includes('2023') ? '2023' : years[1];
  const home = Math.ceil(innerHeight * 1.45) + 8;
  out.years = {};
  for (const name of ['built', 'no-own-layer', 'built']) {
    say('a year, ' + name);
    style.textContent = YEARS[name];
    window.scrollTo(0, home);
    await sleep(900);
    const run = {};
    run.toFar = await record(2100, () => year(far).click());
    run.dimmed = document.querySelectorAll('.tile.is-dimmed').length;
    run.dimmedScroll = await record(1500, scripted(-3000, 1350));
    run.toNear = await record(2100, () => year(near).click());
    run.undim = await record(900, () => year(near).click());
    out.years[name + (out.years[name] ? '-again' : '')] = run;
  }
  style.textContent = '';
  out.errors = errors;
  say('done, sending');
  window.__selftest = out;
  await fetch('/__report?name=selftest-' + (q.get('run') || 'x'), { method: 'POST', body: JSON.stringify(out) }).then(() => say('done')).catch((e) => say('could not send: ' + e));
})();
