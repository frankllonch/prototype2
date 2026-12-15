/* The showcase film. The page holds every scene; the runner (showcase/run.mjs) moves the real
   mouse and calls window.film to move from one to the next. The effects answer to the real
   pointer and wheel, as on the site. Paintings and texts are read from the built site. */
(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ---------------------------------------------------------------- colours */
  const hues = Number(getComputedStyle(root).getPropertyValue('--hues')) || 0;
  let lastHue = -1;
  const hue = () => {
    if (!hues) return '#c0553a';
    let n; do { n = Math.floor(Math.random() * hues); } while (n === lastHue && hues > 1);
    lastHue = n; return `var(--hue-${n})`;
  };

  /* ---------------------------------------------------------------- pointer */
  const ptr = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  let wheelSum = 0;
  addEventListener('wheel', (e) => { e.preventDefault(); wheelSum += e.deltaY; }, { passive: false });

  /* ---------------------------------------------------------------- scenes */
  let current = $('.fx-sc.is-on');
  /** Opens a scene out of the ball: a circle from the pointer grows over the last one. */
  async function go(name, { wipe = true } = {}) {
    const next = $(`.fx-sc[data-sc="${name}"]`);
    if (!next || next === current) return;
    if (!wipe) { current?.classList.remove('is-on'); next.classList.add('is-on'); current = next; return; }
    next.style.setProperty('--wx', `${ptr.x}px`);
    next.style.setProperty('--wy', `${ptr.y}px`);
    next.classList.add('is-opening');
    next.getBoundingClientRect();
    next.classList.add('is-open');
    await wait(950);
    next.classList.add('is-on');
    next.classList.remove('is-opening', 'is-open');
    current?.classList.remove('is-on');
    current = next;
  }

  /* ---------------------------------------------------------------- typing */
  async function type(el, text, step = 60) {
    el.classList.add('caret');
    for (const ch of text) {
      el.textContent += ch;
      await wait(step * (ch === ' ' ? 1.8 : 0.6 + Math.random() * 0.7));
    }
    el.classList.remove('caret');
  }
  async function erase(el, step = 28) {
    el.classList.add('caret');
    while (el.textContent.length) { el.textContent = el.textContent.slice(0, -1); await wait(step); }
  }
  /** Every .fx-sweep answers the pointer with a block from the colour list. */
  for (const el of document.querySelectorAll('.fx-sweep')) {
    el.addEventListener('pointerenter', () => { el.style.setProperty('--paint', hue()); el.classList.add('is-swept'); });
    el.addEventListener('pointerleave', () => { if (!el.dataset.hold) el.classList.remove('is-swept'); });
  }

  /* ---------------------------------------------------------------- paintings */
  const wall = $('.fx-wall');
  const cap = $('.fx-cap');
  const works = [];
  const W = () => innerWidth, H = () => innerHeight;

  /** The paintings, read from the site's own Artwork page. */
  async function load(count = 40) {
    const html = await (await fetch('/artwork/')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tiles = [...doc.querySelectorAll('a.tile')];
    // A spread through the years, newest first.
    const pick = [];
    const stride = tiles.length / count;
    for (let i = 0; i < count && i * stride < tiles.length; i++) pick.push(tiles[Math.floor(i * stride)]);
    const loads = [];
    for (const [i, t] of pick.entries()) {
      const src = [...(t.querySelector('source[type="image/webp"]')?.getAttribute('srcset') ?? '').split(',')]
        .map((s) => s.trim().split(/\s+/)).filter((p) => p[0]);
      const best = src.find((p) => parseInt(p[1]) >= 600) ?? src.at(-1);
      const url = best?.[0] ?? t.querySelector('img')?.getAttribute('src');
      const imgEl = t.querySelector('img');
      const ratio = (Number(imgEl?.getAttribute('width')) || 4) / (Number(imgEl?.getAttribute('height')) || 5);
      const dims = (t.dataset.dimensions ?? '').match(/(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)/);
      const el = document.createElement('div');
      el.className = 'fx-p is-out';
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      el.append(img);
      wall.append(el);
      loads.push(img.decode().catch(() => {}));
      works.push({
        el, ratio, i,
        cm: dims ? parseFloat(dims[1].replace(',', '.')) : 100,
        sh: parseFloat((t.getAttribute('style') ?? '').match(/--sh:\s*([\d.]+)/)?.[1] ?? '1'),
        caption: [`${t.dataset.title ?? ''}, CV${t.dataset.year ?? ''}`, t.dataset.dimensions ?? '', t.dataset.materials ?? ''].filter(Boolean).join('\n'),
        // Where it is, where it is going.
        now: null, pile: null, grid: null, seed: Math.random(),
      });
    }
    await Promise.all(loads);
    // The true shape of each picture, now that it is in.
    for (const w of works) { const img = w.el.querySelector('img'); if (img.naturalWidth) w.ratio = img.naturalWidth / img.naturalHeight; }
  }

  /** A place: centre x, y, width, rotation. */
  const place = (w, p, extra = '') => {
    const h = p.w / w.ratio;
    w.el.style.width = `${p.w}px`;
    w.el.style.height = `${h}px`;
    w.el.style.transform = `translate(${p.x - p.w / 2}px, ${p.y - h / 2}px) rotate(${p.r}deg)${extra}`;
  };

  function pileSpots() {
    const cx = W() / 2, cy = H() * 0.47, base = Math.min(W(), H()) * 0.56;
    for (const w of works) {
      const a = w.seed * Math.PI * 2, d = (0.15 + 0.85 * ((w.i * 0.618) % 1)) * base * 0.55;
      w.pile = { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 1.25, w: base * (0.62 + 0.5 * ((w.i * 0.37) % 1)), r: (w.seed - 0.5) * 14 };
    }
  }

  let cols = 3, scaled = true;
  function gridSpots() {
    const pad = W() * 0.05, top = H() * 0.07, bottom = H() * 0.13;
    const cw = (W() - pad * 2) / cols;
    const rows = Math.ceil(works.length / cols);
    const ch = cw * 1.04;
    const maxCm = Math.max(...works.map((w) => w.cm));
    for (const w of works) {
      const c = w.i % cols, r = Math.floor(w.i / cols);
      const k = scaled ? 0.5 + 0.5 * Math.min(1, w.sh / 1.5) : 0.98;
      let h = ch * 0.9 * k, wd = h * w.ratio;
      if (wd > cw * 0.9 * k) { wd = cw * 0.9 * k; h = wd / w.ratio; }
      w.grid = { x: pad + cw * (c + 0.5), y: top + ch * (r + 0.5), w: wd, r: 0 };
    }
  }

  /** Moves every painting from where it is to its next place, each a little after the last. */
  let moving = 0;
  function travel(to, { ms = 900, stagger = 8, order = (w) => w.i } = {}) {
    const id = ++moving;
    const from = works.map((w) => ({ ...(w.now ?? w[to]) }));
    const start = performance.now();
    return new Promise((resolve) => {
      const tick = (t) => {
        if (id !== moving) return resolve();
        let done = true;
        for (const [k, w] of works.entries()) {
          const local = clamp((t - start - order(w) * stagger) / ms);
          if (local < 1) done = false;
          const e = easeIO(local), a = from[k], b = w[to];
          w.now = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, r: a.r + (b.r - a.r) * e };
          place(w, w.now);
        }
        if (done) resolve(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /** They arrive one by one into the pile, quicker and quicker, then float while they wait. */
  let floating = false;
  async function arrive() {
    pileSpots();
    for (const w of works) { w.now = { ...w.pile }; place(w, w.now); }
    for (const [k, w] of works.entries()) {
      w.el.animate([
        { opacity: 0, transform: `${w.el.style.transform} translateY(6vh) scale(0.86)` },
        { opacity: 1, transform: w.el.style.transform },
      ], { duration: 520, easing: 'cubic-bezier(0.22,1,0.36,1)' });
      w.el.classList.remove('is-out');
      await wait(Math.max(28, 300 * Math.pow(0.86, k)));
    }
    floating = true;
    const float = (t) => {
      if (!floating) return;
      for (const w of works) {
        const f = { ...w.pile, x: w.pile.x + Math.sin(t / 900 + w.seed * 9) * 4, y: w.pile.y + Math.cos(t / 1100 + w.seed * 7) * 5, r: w.pile.r + Math.sin(t / 1300 + w.seed * 5) * 0.8 };
        w.now = f; place(w, f);
      }
      requestAnimationFrame(float);
    };
    requestAnimationFrame(float);
  }

  /** The scroll deals the pile into the grid: each painting on its own slice of the scroll. */
  function deal(span = 1100) {
    floating = false;
    gridSpots();
    wheelSum = 0;
    let p = 0;
    const from = works.map((w) => ({ ...w.now }));
    return new Promise((resolve) => {
      const tick = () => {
        p += (clamp(wheelSum / span) - p) * 0.12;
        let done = true;
        for (const [k, w] of works.entries()) {
          const slot = (k / works.length) * 0.45;
          const local = clamp((p - slot) / 0.55);
          if (local < 0.999) done = false;
          const e = ease(local), a = from[k], b = w.grid;
          w.now = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, r: a.r + (b.r - a.r) * e };
          place(w, w.now);
        }
        if (done && p > 0.995) { for (const w of works) { w.now = { ...w.grid }; place(w, w.now); } resolve(); } else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /* The caption: which painting the pointer is over. */
  let captions = false;
  const under = () => {
    for (let k = works.length - 1; k >= 0; k--) {
      const b = works[k].el.getBoundingClientRect();
      if (ptr.x >= b.left && ptr.x <= b.right && ptr.y >= b.top && ptr.y <= b.bottom && !works[k].el.classList.contains('is-out')) return works[k];
    }
    return null;
  };
  let capFor = null;
  const capTick = () => {
    if (!captions) { root.classList.remove('fx-capping'); return; }
    const w = under();
    if (w !== capFor) { capFor = w; if (w) cap.textContent = w.caption; }
    root.classList.toggle('fx-capping', !!w);
    cap.style.left = `${ptr.x}px`;
    cap.style.top = `${ptr.y}px`;
    requestAnimationFrame(capTick);
  };

  /* Density and scale, from the big controls. */
  const controls = $('.fx-controls');
  for (const b of controls.querySelectorAll('button')) {
    b.addEventListener('click', () => {
      if (b.dataset.cols) {
        cols = Number(b.dataset.cols);
        for (const o of controls.querySelectorAll('[data-cols]')) o.classList.toggle('is-active', o === b);
      } else {
        scaled = b.dataset.scale === 'on';
        for (const o of controls.querySelectorAll('[data-scale]')) o.classList.toggle('is-active', o === b);
      }
      b.style.setProperty('--paint', hue());
      gridSpots();
      travel('grid', { ms: 650, stagger: 3 });
    });
  }

  /* The tilt: one painting comes forward, the rest go, and it leans towards the ball. */
  let tilting = null;
  async function focus() {
    captions = false;
    controls.classList.remove('is-on');
    const w = under() ?? works[5];
    tilting = w;
    w.el.classList.add('is-lead');
    wall.classList.add('is-quiet');
    const big = Math.min(W() * 0.74, H() * 0.62 * w.ratio);
    const from = { ...w.now }, to = { x: W() / 2, y: H() * 0.48, w: big, r: 0 };
    const start = performance.now();
    let lx = 0, ly = 0;
    const tick = (t) => {
      if (tilting !== w) return;
      const e = easeIO(clamp((t - start) / 900));
      const p = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, r: 0 };
      const b = w.el.getBoundingClientRect();
      const tx = clamp((ptr.x - (b.left + b.width / 2)) / (b.width / 2), -1, 1);
      const ty = clamp((ptr.y - (b.top + b.height / 2)) / (b.height / 2), -1, 1);
      lx += (tx - lx) * 0.1; ly += (ty - ly) * 0.1;
      place(w, p, ` rotateY(${(lx * 9).toFixed(2)}deg) rotateX(${(-ly * 9).toFixed(2)}deg)`);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await wait(900);
  }

  /* ---------------------------------------------------------------- the menu */
  const menu = $('.fx-menu');
  const bar = $('.fx-bar');
  const rows = [...menu.querySelectorAll('.fx-row .fx-sweep')];
  rows.forEach((el) => el.addEventListener('click', () => toBar(el.dataset.k)));
  for (const a of bar.querySelectorAll('a')) a.addEventListener('click', (e) => { e.preventDefault(); here(a.dataset.k); });

  function here(k) {
    for (const a of bar.querySelectorAll('a')) {
      const on = a.dataset.k === k;
      if (on) a.style.setProperty('--paint', hue());
      a.classList.toggle('is-here', on);
    }
    if (k === 'artwork' && works[12]) $('.fx-art img').src = works[12].el.querySelector('img').src;
    $('.fx-art').classList.toggle('is-on', k === 'artwork');
    $('.fx-page').classList.toggle('is-on', k === 'about');
  }
  function toBar(k) {
    menu.classList.add('is-bar');
    bar.classList.add('is-on');
    setTimeout(() => here(k), 250);
  }

  /* ---------------------------------------------------------------- the words */
  const words = (el) => {
    const text = el.textContent.trim();
    el.textContent = '';
    return text.split(/\s+/).map((t, i, all) => {
      const s = document.createElement('span');
      s.className = 'fx-w';
      s.textContent = t;
      el.append(s, i < all.length - 1 ? ' ' : '');
      return s;
    });
  };
  const lead = words($('.fx-page .fx-lead'));
  const rest = words($('.fx-page .fx-rest'));
  const more = $('.fx-more');

  /** Written by the scroll: each word owns a slice of it. */
  function writeByScroll(span = 1500) {
    wheelSum = 0;
    let p = 0;
    return new Promise((resolve) => {
      const tick = () => {
        p += (clamp(wheelSum / span) - p) * 0.16;
        const n = Math.round(p * lead.length);
        lead.forEach((w, i) => w.classList.toggle('is-in', i < n));
        if (n >= lead.length) { more.classList.add('is-on'); resolve(); } else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  /** Read more: the rest arrives a word at a time, all of it within a couple of seconds. */
  more.addEventListener('click', async (e) => {
    e.preventDefault();
    more.classList.remove('is-on');
    const beat = Math.min(70, 2200 / rest.length);
    for (const w of rest) { w.classList.add('is-in'); await wait(beat); }
  });

  /* ---------------------------------------------------------------- cards */
  const card = (name) => {
    const sc = $(`.fx-sc[data-sc="${name}"]`), word = $('.fx-sweep', sc);
    return {
      type: (t) => type(word, t, 64),
      swap: async (t) => { word.dataset.hold = '1'; await erase(word); await type(word, t, 58); delete word.dataset.hold; },
      night: () => sc.classList.add('is-night'),
    };
  };
  for (const sc of document.querySelectorAll('.fx-card')) {
    const word = $('.fx-sweep', sc);
    word.addEventListener('click', () => { if (sc.dataset.sc === 'outro') sc.classList.add('is-night'); });
  }

  window.film = {
    ready: (async () => { await load(); })(),
    go, arrive, deal, focus, writeByScroll,
    intro: card('intro'), outro: card('outro'),
    captions(on) { captions = on; if (on) requestAnimationFrame(capTick); },
    controls(on) { controls.classList.toggle('is-on', on); },
    /** Where painting n is now, for the runner. */
    at(n) { const b = works[n].el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; },
  };
})();
