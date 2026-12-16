/* The showcase film. The page holds every scene; the runner (showcase/run.mjs, film.mjs) moves
   the real mouse and calls window.film to move from one to the next. The effects answer to the
   real pointer and wheel, as on the site. Paintings, texts and photographs are read from the
   built site, so the film always shows what the site has. */
(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const W = () => innerWidth, H = () => innerHeight;

  /* ---------------------------------------------------------------- colours */
  const hues = Number(getComputedStyle(root).getPropertyValue('--hues')) || 0;
  let lastHue = -1;
  const hue = () => {
    if (!hues) return '#c0553a';
    let n; do { n = Math.floor(Math.random() * hues); } while (n === lastHue && hues > 1);
    lastHue = n; return `var(--hue-${n})`;
  };

  /* ---------------------------------------------------------------- pointer and wheel */
  const ptr = { x: W() * 0.8, y: H() * 0.7, vx: 0, vy: 0, at: 0 };
  addEventListener('pointermove', (e) => {
    const dt = (e.timeStamp - ptr.at) / 1000;
    // Smoothed, as on the site: single events are jumpy, and a jolt would fling a painting.
    if (dt > 0 && dt < 0.2) {
      ptr.vx += ((e.clientX - ptr.x) / dt - ptr.vx) * 0.4;
      ptr.vy += ((e.clientY - ptr.y) / dt - ptr.vy) * 0.4;
    }
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.at = e.timeStamp;
  }, { passive: true });
  let wheelSum = 0;
  addEventListener('wheel', (e) => { e.preventDefault(); wheelSum += e.deltaY; }, { passive: false });

  /**
   * A stretch driven by the scroll: `arm` starts it (and zeroes the wheel, before the runner
   * scrolls), `onP` hears the eased progress every frame, and `done` resolves as it comes to
   * rest, so the next move starts while the last few pixels settle.
   */
  let armed = null;
  function arm(span, onP, { follow = 0.13 } = {}) {
    wheelSum = 0;
    let p = 0;
    const run = { done: null };
    run.done = new Promise((resolve) => {
      const tick = () => {
        p += (clamp(wheelSum / span) - p) * follow;
        const end = p > 0.996;
        onP(end ? 1 : p);
        if (p > 0.95) resolve();
        if (!end) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    armed = run;
  }

  /* ---------------------------------------------------------------- the sweep, tight */
  /** Where the capitals sit in the line, so the block hugs them, as much above as below. */
  async function fitSweep() {
    await document.fonts.ready;
    const fam = getComputedStyle(document.body).fontFamily;
    try { await document.fonts.load(`500 100px ${fam}`, 'H'); } catch { /* the fallback */ }
    const probe = document.createElement('span');
    probe.className = 'fx-big';
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;font-size:100px;display:inline-block;visibility:hidden';
    probe.textContent = 'H';
    const mark = document.createElement('span');
    mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    probe.append(mark);
    document.body.append(probe);
    const base = mark.getBoundingClientRect().top - probe.getBoundingClientRect().top;
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `500 100px ${fam}`;
    const cap = ctx.measureText('H').actualBoundingBoxAscent || 70;
    probe.remove();
    root.style.setProperty('--cap-top', `${((base - cap) / 100).toFixed(4)}em`);
    root.style.setProperty('--cap-h', `${(cap / 100).toFixed(4)}em`);
  }
  const fitted = fitSweep();

  for (const el of $$('.fx-sweep')) {
    el.addEventListener('pointerenter', () => {
      // A word being rewritten under the ball keeps its colour.
      if (!(el.dataset.hold && el.classList.contains('is-swept'))) el.style.setProperty('--paint', el.dataset.paint || hue());
      el.classList.add('is-swept');
    });
    el.addEventListener('pointerleave', () => { if (!el.dataset.hold) el.classList.remove('is-swept'); });
  }

  /* ---------------------------------------------------------------- scenes */
  let current = $('.fx-sc.is-on');
  /**
   * The next scene: `wipe` opens it out of the ball (a circle from the pointer grows over the
   * last one), `fade` lays it over the last one softly, `cut` at once.
   */
  async function go(name, { mode = 'wipe' } = {}) {
    const next = $(`.fx-sc[data-sc="${name}"]`);
    if (!next || next === current) return;
    const last = current;
    current = next;
    if (mode === 'cut') { last?.classList.remove('is-on'); next.classList.add('is-on'); return; }
    next.style.setProperty('--wx', `${ptr.x}px`);
    next.style.setProperty('--wy', `${ptr.y}px`);
    const cls = mode === 'fade' ? 'is-fading' : 'is-opening';
    next.classList.add(cls);
    next.getBoundingClientRect();
    next.classList.add('is-open');
    await wait(mode === 'fade' ? 480 : 820);
    next.classList.add('is-on');
    next.classList.remove(cls, 'is-open');
    last?.classList.remove('is-on');
  }

  /* ---------------------------------------------------------------- typing */
  async function type(el, text, step = 60) {
    el.classList.add('fx-caret');
    for (const ch of text) {
      el.textContent += ch;
      await wait(step * (ch === ' ' ? 1.8 : 0.6 + Math.random() * 0.7));
    }
    el.classList.remove('fx-caret');
  }
  async function erase(el, step = 26) {
    el.classList.add('fx-caret');
    while (el.textContent.length) { el.textContent = el.textContent.slice(0, -1); await wait(step); }
  }

  /* ---------------------------------------------------------------- reading the site */
  const page = async (url) => new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
  /** The webp of a <picture> at least `min` wide, else its biggest, else its <img>. */
  const pick = (pic, min = 600) => {
    const set = (pic?.querySelector('source[type="image/webp"]')?.getAttribute('srcset') ?? '')
      .split(',').map((s) => s.trim().split(/\s+/)).filter((p) => p[0]);
    return (set.find((p) => parseInt(p[1]) >= min) ?? set.at(-1))?.[0] ?? pic?.querySelector('img')?.getAttribute('src');
  };
  const decode = (src) => { const img = new Image(); img.decoding = 'async'; img.src = src; return img.decode().then(() => img, () => img); };
  const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

  /* ---------------------------------------------------------------- paintings */
  const wall = $('.fx-wall');
  const works = [];
  /** Only the paintings of these years. */
  const YEARS = ['2026', '2025'];

  async function loadPaintings(doc, count = 48) {
    const tiles = $$('a.tile', doc).filter((t) => YEARS.includes(t.dataset.year));
    const stride = tiles.length / count;
    const picked = [];
    for (let i = 0; i < count && i * stride < tiles.length; i++) picked.push(tiles[Math.floor(i * stride)]);
    const imgs = await Promise.all(picked.map((t) => decode(pick(t.querySelector('picture'), 600))));
    picked.forEach((t, i) => {
      const img = imgs[i];
      const el = document.createElement('div');
      el.className = 'fx-p is-out';
      el.append(img);
      wall.append(el);
      works.push({
        el, img, i, seed: Math.random(),
        big: pick(t.querySelector('picture'), 1300),
        ratio: img.naturalWidth ? img.naturalWidth / img.naturalHeight : 0.8,
        sh: parseFloat((t.getAttribute('style') ?? '').match(/--sh:\s*([\d.]+)/)?.[1] ?? '1'),
        now: null, pile: null, grid: null, d: null,
      });
    });
    // The one the tilt brings forward, sharp at its size.
    if (works[1]) works[1].bigImg = await decode(works[1].big);
  }

  /** A place: centre x, y, width. */
  const place = (w, p, extra = '') => {
    const h = p.w / w.ratio;
    w.el.style.width = `${p.w}px`;
    w.el.style.height = `${h}px`;
    w.el.style.transform = `translate(${(p.x - p.w / 2).toFixed(1)}px, ${(p.y - h / 2).toFixed(1)}px)${extra}`;
  };
  const mix = (a, b, e) => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e });

  /** The pile, over the whole frame: a loose grid, each painting nudged off its cell, upright. */
  function pileSpots() {
    const cols = 6, rows = Math.ceil(works.length / cols);
    const x0 = W() * 0.02, x1 = W() * 0.98, y0 = H() * 0.025, y1 = H() * 0.975;
    const cw = (x1 - x0) / cols, ch = (y1 - y0) / rows;
    const order = works.map((w) => w).sort((a, b) => a.seed - b.seed);
    order.forEach((w, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      const jx = (((w.i * 0.618) % 1) - 0.5) * cw * 0.7, jy = (((w.i * 0.382) % 1) - 0.5) * ch * 0.6;
      w.pile = { x: x0 + cw * (c + 0.5) + jx, y: y0 + ch * (r + 0.5) + jy, w: W() * (0.165 + 0.088 * ((w.i * 0.73) % 1)) };
    });
  }

  /** The grid: it takes the whole frame; magnified, it runs on past the foot. */
  let cols = 6, scaled = true;
  function gridSpots() {
    const pad = W() * 0.035, top0 = H() * 0.03, bottom = H() * 0.105;
    const cw = (W() - pad * 2) / cols;
    const rows = Math.ceil(works.length / cols);
    const ch = Math.max(cw * 1.04, (H() - top0 - bottom) / rows);
    const top = top0 + Math.max(0, (H() - top0 - bottom - rows * ch) / 2);
    for (const w of works) {
      const c = w.i % cols, r = Math.floor(w.i / cols);
      const k = scaled ? 0.55 + 0.45 * Math.min(1, w.sh / 1.5) : 0.98;
      let h = ch * 0.84 * k, wd = h * w.ratio;
      if (wd > cw * 0.88 * k) { wd = cw * 0.88 * k; h = wd / w.ratio; }
      w.grid = { x: pad + cw * (c + 0.5), y: top + ch * (r + 0.5), w: wd };
    }
  }

  /** Every painting from where it is to its next place, each a little after the last. */
  let moving = 0;
  function travel(to, { ms = 560, stagger = 2 } = {}) {
    const id = ++moving;
    const from = works.map((w) => ({ ...(w.now ?? w[to]) }));
    const start = performance.now();
    return new Promise((resolve) => {
      const tick = (t) => {
        if (id !== moving) return resolve();
        let done = true;
        works.forEach((w, k) => {
          const local = clamp((t - start - w.i * stagger) / ms);
          if (local < 1) done = false;
          w.now = mix(from[k], w[to], easeIO(local));
          place(w, w.now);
        });
        if (done) resolve(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /*
   * THE WATER, as on the site (WATER in client/pile.ts): while they wait the paintings bob, and
   * the ball pushes them aside as it goes through, more the faster it goes; each comes home slowly.
   */
  const WATER = { reach: 0.16, drag: 2.2, push: 700, still: 0.2, fast: 900, thick: 3, home: 1, limit: 0.2, bob: 6, sway: 6 };
  let floating = false;
  function float() {
    let last = performance.now();
    const step = (t) => {
      if (!floating) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const fade = Math.exp(-6 * dt);
      ptr.vx *= fade; ptr.vy *= fade;
      const reach = WATER.reach * H(), tether = WATER.limit * H(), slow = Math.exp(-WATER.thick * dt);
      const force = WATER.push * (WATER.still + (1 - WATER.still) * Math.min(1, Math.hypot(ptr.vx, ptr.vy) / WATER.fast));
      const sway = (t / 1000) * (2 * Math.PI / WATER.sway);
      for (const w of works) {
        const d = w.d;
        const X = w.pile.x + d.x, Y = w.pile.y + d.y;
        const hw = w.pile.w / 2, hh = w.pile.w / w.ratio / 2;
        const gap = Math.hypot(ptr.x - clamp(ptr.x, X - hw, X + hw), ptr.y - clamp(ptr.y, Y - hh, Y + hh));
        const feel = Math.exp(-((gap / reach) ** 2));
        const away = Math.hypot(X - ptr.x, Y - ptr.y) || 1;
        d.vx += ((ptr.vx - d.vx) * WATER.drag + ((X - ptr.x) / away) * force) * feel * dt;
        d.vy += ((ptr.vy - d.vy) * WATER.drag + ((Y - ptr.y) / away) * force) * feel * dt;
        d.vx = (d.vx - d.x * WATER.home * dt) * slow;
        d.vy = (d.vy - d.y * WATER.home * dt) * slow;
        d.x += d.vx * dt; d.y += d.vy * dt;
        const far = Math.hypot(d.x, d.y);
        if (far > tether) { d.x *= tether / far; d.y *= tether / far; }
        w.now = {
          x: X + WATER.bob * Math.sin(sway + d.phase),
          y: Y + WATER.bob * Math.cos(sway * 0.83 + d.phase * 1.7),
          w: w.pile.w,
        };
        place(w, w.now);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** They pop in one by one, quicker and quicker, as on the site (no fade), and float. */
  async function arrive(ms = 1500) {
    pileSpots();
    for (const w of works) {
      w.d = { x: 0, y: 0, vx: 0, vy: 0, phase: w.seed * Math.PI * 2 };
      w.now = { ...w.pile };
      place(w, w.now);
    }
    floating = true;
    float();
    const order = [...works].sort((a, b) => ((a.i * 0.437) % 1) - ((b.i * 0.437) % 1));
    const start = performance.now(), n = Math.max(1, order.length - 1);
    for (const [k, w] of order.entries()) {
      const left = start + ms * Math.pow(k / n, 0.7) - performance.now();
      if (left > 4) await wait(left);
      w.el.classList.remove('is-out');
    }
  }

  /** The scroll deals them into the grid, each on its own slice of the scroll. */
  function armDeal(span) {
    floating = false;
    gridSpots();
    const from = works.map((w) => ({ ...w.now }));
    arm(span, (p) => {
      works.forEach((w, k) => {
        const local = clamp((p - (k / works.length) * 0.45) / 0.55);
        w.now = mix(from[k], w.grid, ease(local));
        place(w, w.now);
      });
    });
  }

  const under = () => {
    for (let k = works.length - 1; k >= 0; k--) {
      const b = works[k].el.getBoundingClientRect();
      if (ptr.x >= b.left && ptr.x <= b.right && ptr.y >= b.top && ptr.y <= b.bottom) return works[k];
    }
    return null;
  };

  /* Density and scale, from the big controls. */
  const controls = $('.fx-controls');
  for (const b of $$('button', controls)) {
    b.addEventListener('click', () => {
      if (b.dataset.cols) {
        cols = Number(b.dataset.cols);
        for (const o of $$('[data-cols]', controls)) o.classList.toggle('is-active', o === b);
      } else {
        scaled = b.dataset.scale === 'on';
        for (const o of $$('[data-scale]', controls)) o.classList.toggle('is-active', o === b);
      }
      b.style.setProperty('--paint', hue());
      gridSpots();
      travel('grid');
    });
  }

  /* The tilt: one painting comes forward, the rest go, and it leans towards the ball. */
  let tilting = null;
  async function focus() {
    controls.classList.remove('is-on');
    const w = under() ?? works[1];
    tilting = w;
    if (w.bigImg) w.el.replaceChildren(w.bigImg);
    w.el.classList.add('is-lead');
    wall.classList.add('is-quiet');
    const big = Math.min(W() * 0.86, H() * 0.7 * w.ratio);
    const from = { ...w.now }, to = { x: W() / 2, y: H() * 0.48, w: big };
    const start = performance.now();
    let lx = 0, ly = 0;
    const tick = (t) => {
      if (tilting !== w) return;
      const p = mix(from, to, easeIO(clamp((t - start) / 720)));
      const b = w.el.getBoundingClientRect();
      const tx = clamp((ptr.x - (b.left + b.width / 2)) / (b.width / 2), -1, 1);
      const ty = clamp((ptr.y - (b.top + b.height / 2)) / (b.height / 2), -1, 1);
      lx += (tx - lx) * 0.1; ly += (ty - ly) * 0.1;
      place(w, p, ` rotateY(${(lx * 9).toFixed(2)}deg) rotateX(${(-ly * 9).toFixed(2)}deg)`);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await wait(720);
  }

  /* ---------------------------------------------------------------- the menu and its pages */
  const menu = $('.fx-menu');
  const bar = $('.fx-bar');
  for (const el of $$('.fx-row .fx-sweep', menu)) el.addEventListener('click', () => toBar(el.dataset.k));
  for (const a of $$('a', bar)) a.addEventListener('click', (e) => { e.preventDefault(); here(a.dataset.k); });

  function here(k) {
    for (const a of $$('a', bar)) {
      const on = a.dataset.k === k;
      if (on && !a.classList.contains('is-here')) a.style.setProperty('--paint', hue());
      a.classList.toggle('is-here', on);
    }
    for (const pg of $$('.fx-pg')) pg.classList.toggle('is-on', pg.dataset.k === k);
    if (k === 'about' && !typing) typing = wait(260).then(writeAbout);
  }
  function toBar(k) {
    menu.classList.add('is-bar');
    bar.classList.add('is-on');
    setTimeout(() => here(k), 220);
  }

  /*
   * Lists answer the ball in a colour of their own, each time a new one, and only while it is
   * really over them: read from the pointer every frame, so nothing stays lit when the page moves
   * under a still ball. While a stretch scrolls the page, nothing lights.
   */
  let lit = null, hoverMuted = false;
  const hoverTick = () => {
    const el = hoverMuted ? null : document.elementFromPoint(ptr.x, ptr.y)?.closest('.fx-xrow, .fx-go') ?? null;
    if (el !== lit) {
      lit?.classList.remove('is-hue');
      if (el) { el.style.setProperty('--paint', el.dataset.paint || hue()); el.classList.add('is-hue'); }
      lit = el;
    }
    requestAnimationFrame(hoverTick);
  };
  requestAnimationFrame(hoverTick);

  function buildExhibitions(doc) {
    const box = $('.fx-xrows');
    $$('#solo-shows .xrow', doc).slice(0, 11).forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'fx-xrow';
      row.dataset.clickable = '';
      row.style.setProperty('--i', i);
      row.innerHTML = `<div><b></b><span></span></div><i></i>`;
      row.querySelector('b').textContent = clean(r.querySelector('.exh-title')?.textContent);
      row.querySelector('span').textContent = clean(r.querySelector('.exh-venue')?.textContent);
      row.querySelector('i').textContent = clean(r.querySelector('.exh-year')?.textContent);
      box.append(row);
    });
  }

  async function buildChart(doc) {
    $('.fx-chart-title').textContent = clean($('.chart-title', doc)?.textContent);
    for (const p of $$('.chart-statement p', doc).slice(0, 2)) {
      const el = document.createElement('p');
      el.innerHTML = p.innerHTML;
      $('.fx-chart-text').append(el);
    }
    $('.fx-price').textContent = clean($('.chart-price', doc)?.textContent);
    const track = $('.fx-chart .fx-track');
    const imgs = await Promise.all($$('.chart-reel .about-reel-item picture', doc).slice(0, 9).map((pic) => decode(pick(pic, 400))));
    for (const img of imgs) track.append(img);
  }

  const who = { el: $('.fx-typed-who'), node: document.createTextNode(''), text: '' };
  const lead = { el: $('.fx-typed-text'), node: document.createTextNode(''), text: '' };
  const caret = $('.fx-typed-caret');
  who.el.append(who.node, caret);
  lead.el.append(lead.node);
  let typing = null;
  /** Typed letter by letter, the line naming her first, then the lead, the caret going along. */
  async function writeAbout(ms = 2300) {
    const all = who.text.length + lead.text.length;
    const step = ms / Math.max(1, all);
    for (const part of [who, lead]) {
      part.el.append(caret);
      for (let i = 1; i <= part.text.length; i++) {
        part.node.data = part.text.slice(0, i);
        const ch = part.text[i - 1];
        await wait(step * (ch === ' ' ? 1.5 : ch === ',' || ch === '.' ? 2.2 : 0.75 + Math.random() * 0.4));
      }
    }
    caret.style.visibility = 'hidden';
  }
  async function buildAbout(doc) {
    who.text = clean($('.about-who', doc)?.textContent);
    // The first two sentences: the opening that is written.
    lead.text = clean($('.about-lead', doc)?.textContent).split(/(?<=\.)\s+/).slice(0, 2).join(' ');
    const track = $('.fx-about .fx-track');
    const imgs = await Promise.all($$('.about-reel-item picture', doc).slice(0, 8).map((pic) => decode(pick(pic, 400))));
    for (const img of imgs) track.append(img);

    // The record: solo exhibitions, art fairs (with one more), private collections.
    const record = $('.fx-record');
    const column = (label, items) => {
      const col = document.createElement('section');
      col.innerHTML = `<h3 class="fx-rec"></h3><ul></ul>`;
      col.querySelector('h3').textContent = label;
      for (const lines of items) {
        const li = document.createElement('li');
        li.className = 'fx-rec';
        const go = document.createElement('div');
        go.className = 'fx-go';
        go.dataset.clickable = '';
        if (lines.quins) go.dataset.quins = '';
        for (const [tag, text] of lines) {
          const s = document.createElement(tag);
          s.textContent = text;
          go.append(s);
        }
        li.append(go);
        col.querySelector('ul').append(li);
      }
      record.append(col);
    };
    const shows = (label, n) => {
      const sec = $$('.about-shows', doc).find((s) => clean($('.about-label', s)?.textContent).toLowerCase() === label.toLowerCase());
      return $$('.about-go', sec ?? doc.createElement('div')).slice(0, n).map((a) => [
        ['em', clean($('.about-show-when', a)?.textContent)],
        ['b', clean($('.about-show-title', a)?.textContent)],
        ...$$('.about-show-line', a).map((s) => ['span', clean(s.textContent)]),
        ['span', clean($('.about-show-place', a)?.textContent)],
      ].filter(([, t]) => t));
    };
    const fairs = shows('Art fairs', 3);
    // The studio, as if it were an art fair.
    const quins = [['em', '2026'], ['b', 'Quins Webs'], ['span', 'Creat amb amor per'], ['span', 'Frank Llonch i Laia Puig']];
    quins.quins = true;
    fairs.splice(1, 0, quins);
    const collections = $$('.about-collections .about-go', doc).slice(0, 4).map((a) => [
      ['b', clean($('.about-collection-name', a)?.textContent)],
      ['span', clean($('.about-collection-place', a)?.textContent)],
    ]);
    column('Solo exhibitions', shows('Solo exhibitions', 4));
    column('Art fairs', fairs);
    column('Private collections', collections);
  }

  /** Color Chart: the photographs go round with the scroll. */
  function armChart(span) {
    const track = $('.fx-chart .fx-track');
    const run = Math.min(W() * 0.7, Math.max(0, track.scrollWidth - W()));
    arm(span, (p) => { track.style.transform = `translate3d(${(-run * p).toFixed(2)}px, 0, 0)`; }, { follow: 0.07 });
  }

  /**
   * About, once written: the scroll brings the photographs in, running sideways, climbs as
   * far as the record needs, and the record blurs in. Nothing lights while it moves.
   */
  function armAbout(span) {
    const col = $('.fx-col'), track = $('.fx-about .fx-track'), reel = $('.fx-about-reel');
    const record = $('.fx-record');
    const recs = $$('.fx-rec', record);
    const climb = Math.max(0, record.getBoundingClientRect().bottom - H() * 0.93);
    const run = Math.min(W() * 0.6, Math.max(0, track.scrollWidth - W() * 0.8));
    hoverMuted = true;
    arm(span, (p) => {
      reel.style.opacity = Math.max(0.001, clamp(p / 0.22)).toFixed(3);
      reel.style.transform = `translate3d(0, ${((1 - ease(clamp(p / 0.3))) * 5).toFixed(2)}vh, 0)`;
      track.style.transform = `translate3d(${(-run * p).toFixed(2)}px, 0, 0)`;
      col.style.transform = `translate3d(0, ${(-climb * easeIO(clamp((p - 0.2) / 0.8))).toFixed(1)}px, 0)`;
      if (p > 0.35) recs.forEach((r, i) => { if (!r.classList.contains('is-in')) setTimeout(() => r.classList.add('is-in'), i * 35); });
      if (p >= 1) hoverMuted = false;
    }, { follow: 0.09 });
  }

  /* ---------------------------------------------------------------- cards */
  const card = (name) => {
    const sc = $(`.fx-sc[data-sc="${name}"]`), word = $('.fx-sweep', sc);
    return {
      word,
      type: (t) => type(word, t, 64),
      swap: async (t) => { word.dataset.hold = '1'; await erase(word); await type(word, t, 58); delete word.dataset.hold; },
    };
  };
  const intro = card('intro'), outro = card('outro');
  // Link a la bio: one of the site's light greens.
  outro.word.dataset.paint = getComputedStyle(root).getPropertyValue('--hue-10').trim() || '#73a06d';
  /** Quins Webs: the page goes with the click, and the last card is there. */
  let left = null;
  document.addEventListener('pointerdown', (e) => {
    if (left || !e.target.closest?.('.fx-go[data-quins]')) return;
    left = go('outro', { mode: 'fade' });
  });
  /** The last click: the words go, and we are back on the first card, empty, as the film began. */
  let looped = null;
  outro.word.addEventListener('pointerup', () => {
    if (looped) return;
    looped = (async () => {
      outro.word.dataset.hold = '1';
      outro.word.classList.remove('is-swept');
      await wait(260);
      await erase(outro.word, 22);
      outro.word.classList.remove('fx-caret');
      intro.word.textContent = '';
      intro.word.classList.remove('is-swept');
      await go('intro', { mode: 'cut' });
    })();
  });

  window.film = {
    ready: (async () => {
      const [art, exh, chart, home] = await Promise.all(['/artwork/', '/exhibitions/', '/color-chart/', '/'].map(page));
      await Promise.all([loadPaintings(art), buildChart(chart), buildAbout(home), fitted]);
      buildExhibitions(exh);
    })(),
    go, arrive, focus, intro, outro,
    armDeal, armChart, armAbout,
    /** Resolves when the stretch the runner armed is over. */
    done: () => armed?.done,
    looped: () => looped,
    left: () => left,
    typed: () => typing,
    controls(on) { controls.classList.toggle('is-on', on); },
    /** Where painting n is now, for the runner. */
    at(n) { const b = works[n].el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; },
  };
})();
