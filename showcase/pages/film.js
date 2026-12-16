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
  const ptr = { x: W() * 0.8, y: H() * 0.7 };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  let wheelSum = 0;
  addEventListener('wheel', (e) => { e.preventDefault(); wheelSum += e.deltaY; }, { passive: false });

  /**
   * A stretch driven by the scroll: `arm` starts it (and zeroes the wheel, before the runner
   * scrolls), `onP` hears the eased progress every frame, and `done` resolves at the end.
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
        if (end) resolve(); else requestAnimationFrame(tick);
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
    el.addEventListener('pointerenter', () => { el.style.setProperty('--paint', hue()); el.classList.add('is-swept'); });
    el.addEventListener('pointerleave', () => { if (!el.dataset.hold) el.classList.remove('is-swept'); });
  }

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
  const cap = $('.fx-cap');
  const works = [];

  async function loadPaintings(doc, count = 40) {
    const tiles = $$('a.tile', doc);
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
        el, i, seed: Math.random(),
        ratio: img.naturalWidth ? img.naturalWidth / img.naturalHeight : 0.8,
        sh: parseFloat((t.getAttribute('style') ?? '').match(/--sh:\s*([\d.]+)/)?.[1] ?? '1'),
        caption: [`${t.dataset.title ?? ''}, CV${t.dataset.year ?? ''}`, t.dataset.dimensions ?? '', t.dataset.materials ?? ''].filter(Boolean).join('\n'),
        now: null, pile: null, grid: null,
      });
    });
  }

  /** A place: centre x, y, width. */
  const place = (w, p, extra = '') => {
    const h = p.w / w.ratio;
    w.el.style.width = `${p.w}px`;
    w.el.style.height = `${h}px`;
    w.el.style.transform = `translate(${(p.x - p.w / 2).toFixed(1)}px, ${(p.y - h / 2).toFixed(1)}px)${extra}`;
  };
  const mix = (a, b, e) => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e });

  /** The pile, spread over the frame: a loose grid, each painting nudged off its cell, upright. */
  function pileSpots() {
    const cols = 5, rows = Math.ceil(works.length / cols);
    const x0 = W() * 0.1, x1 = W() * 0.9, y0 = H() * 0.1, y1 = H() * 0.84;
    const cw = (x1 - x0) / cols, ch = (y1 - y0) / rows;
    const order = works.map((w) => w).sort((a, b) => a.seed - b.seed);
    order.forEach((w, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      const jx = (((w.i * 0.618) % 1) - 0.5) * cw * 0.7, jy = (((w.i * 0.382) % 1) - 0.5) * ch * 0.6;
      w.pile = { x: x0 + cw * (c + 0.5) + jx, y: y0 + ch * (r + 0.5) + jy, w: W() * (0.15 + 0.08 * ((w.i * 0.73) % 1)) };
    });
  }

  let cols = 6, scaled = true;
  function gridSpots() {
    const pad = W() * 0.05, bottom = H() * 0.11;
    const cw = (W() - pad * 2) / cols, ch = cw * 1.04;
    const rows = Math.ceil(works.length / cols);
    // When they all fit, the grid stands in the middle of what is left above the controls.
    const top = Math.max(H() * 0.05, (H() - bottom - rows * ch) / 2);
    for (const w of works) {
      const c = w.i % cols, r = Math.floor(w.i / cols);
      const k = scaled ? 0.5 + 0.5 * Math.min(1, w.sh / 1.5) : 0.98;
      let h = ch * 0.74 * k, wd = h * w.ratio;
      if (wd > cw * 0.76 * k) { wd = cw * 0.76 * k; h = wd / w.ratio; }
      w.grid = { x: pad + cw * (c + 0.5), y: top + ch * (r + 0.5), w: wd };
    }
  }

  /** Every painting from where it is to its next place, each a little after the last. */
  let moving = 0;
  function travel(to, { ms = 900, stagger = 8 } = {}) {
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

  /** They arrive one by one, all over the frame, quicker and quicker; then float while they wait. */
  let floating = false;
  async function arrive() {
    pileSpots();
    for (const w of works) { w.now = { ...w.pile }; place(w, w.now); }
    const order = [...works].sort((a, b) => ((a.i * 0.437) % 1) - ((b.i * 0.437) % 1));
    floating = true;
    const float = (t) => {
      if (!floating) return;
      for (const w of works) {
        w.now = { ...w.pile, x: w.pile.x + Math.sin(t / 900 + w.seed * 9) * 4, y: w.pile.y + Math.cos(t / 1100 + w.seed * 7) * 5 };
        place(w, w.now);
      }
      requestAnimationFrame(float);
    };
    requestAnimationFrame(float);
    for (const [k, w] of order.entries()) {
      w.el.animate([
        { opacity: 0, scale: '0.82', translate: '0 3vh' },
        { opacity: 1, scale: '1', translate: '0 0' },
      ], { duration: 480, easing: 'cubic-bezier(0.22,1,0.36,1)' });
      w.el.classList.remove('is-out');
      await wait(Math.max(26, 280 * Math.pow(0.88, k)));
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

  /* The caption: over a painting the ball becomes its name; between two, the ball is back. */
  let captions = false, capFor = null;
  const under = () => {
    for (let k = works.length - 1; k >= 0; k--) {
      const b = works[k].el.getBoundingClientRect();
      if (ptr.x >= b.left && ptr.x <= b.right && ptr.y >= b.top && ptr.y <= b.bottom) return works[k];
    }
    return null;
  };
  const capTick = () => {
    if (!captions) { root.classList.remove('fx-capping'); capFor = null; return; }
    const w = under();
    if (w !== capFor) { capFor = w; if (w) cap.textContent = w.caption; }
    root.classList.toggle('fx-capping', !!w);
    cap.style.left = `${ptr.x}px`;
    cap.style.top = `${ptr.y}px`;
    requestAnimationFrame(capTick);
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
      travel('grid', { ms: 650, stagger: 3 });
    });
  }

  /* The tilt: one painting comes forward, the rest go, and it leans towards the ball. */
  let tilting = null;
  async function focus() {
    captions = false;
    controls.classList.remove('is-on');
    const w = under() ?? works[1];
    tilting = w;
    w.el.classList.add('is-lead');
    wall.classList.add('is-quiet');
    const big = Math.min(W() * 0.74, H() * 0.6 * w.ratio);
    const from = { ...w.now }, to = { x: W() / 2, y: H() * 0.48, w: big };
    const start = performance.now();
    let lx = 0, ly = 0;
    const tick = (t) => {
      if (tilting !== w) return;
      const p = mix(from, to, easeIO(clamp((t - start) / 900)));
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
  }
  function toBar(k) {
    menu.classList.add('is-bar');
    bar.classList.add('is-on');
    setTimeout(() => here(k), 220);
  }

  /** Lists answer the pointer in a colour of their own, each time a new one. */
  const hueOnHover = (el) => {
    el.addEventListener('pointerenter', () => { el.style.setProperty('--paint', hue()); el.classList.add('is-hue'); });
    el.addEventListener('pointerleave', () => el.classList.remove('is-hue'));
  };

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
      hueOnHover(row);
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
    const imgs = await Promise.all($$('.chart-reel .about-reel-item picture', doc).map((pic) => decode(pick(pic, 600))));
    for (const img of imgs) track.append(img);
  }

  const lead = { el: $('.fx-typed-text'), text: '' };
  async function buildAbout(doc) {
    $('.fx-who').textContent = clean($('.about-who', doc)?.textContent);
    // The first two sentences: the opening the scroll types.
    lead.text = clean($('.about-lead', doc)?.textContent).split(/(?<=\.)\s+/).slice(0, 2).join(' ');
    const track = $('.fx-about .fx-track');
    const imgs = await Promise.all($$('.about-reel-item picture', doc).slice(0, 8).map((pic) => decode(pick(pic, 800))));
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
        hueOnHover(go);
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
    const run = Math.max(0, track.scrollWidth - W() * 0.7);
    arm(span, (p) => { track.style.transform = `translateX(${(-run * p).toFixed(1)}px)`; }, { follow: 0.1 });
  }

  /**
   * About: the scroll types the lead a letter at a time; then the page climbs to the
   * photographs, which run sideways; then to the record, its entries blurring in.
   */
  function armAbout(span) {
    const col = $('.fx-col'), track = $('.fx-about .fx-track'), reel = $('.fx-about-reel');
    const recs = $$('.fx-record .fx-rec');
    const caret = $('.fx-typed-caret');
    const n = lead.text.length;
    // How far the page climbs: the reel into the middle, then the record in view.
    const reelAt = reel.offsetTop - H() * 0.28;
    const recordAt = $('.fx-record').offsetTop - H() * 0.16;
    const run = Math.max(0, track.scrollWidth - W() * 0.8);
    arm(span, (p) => {
      const typed = clamp(p / 0.42);
      lead.el.textContent = lead.text.slice(0, Math.round(typed * n));
      caret.style.visibility = typed >= 1 ? 'hidden' : '';
      const up = p < 0.42 ? 0 : p < 0.7 ? easeIO((p - 0.42) / 0.28) * reelAt : reelAt + easeIO(clamp((p - 0.7) / 0.24)) * (recordAt - reelAt);
      col.style.transform = `translateY(${(-up).toFixed(1)}px)`;
      track.style.transform = `translateX(${(-run * clamp((p - 0.4) / 0.6)).toFixed(1)}px)`;
      // The photographs come in once the lead is written.
      reel.style.opacity = clamp((p - 0.36) / 0.08).toFixed(3);
      reel.style.transform = `translateY(${((1 - clamp((p - 0.36) / 0.1)) * 6).toFixed(2)}vh)`;
      if (p > 0.8) recs.forEach((r, i) => { if (!r.classList.contains('is-in')) setTimeout(() => r.classList.add('is-in'), i * 45); });
    }, { follow: 0.11 });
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
      await go('intro', { wipe: false });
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
    captions(on) { captions = on; if (on) requestAnimationFrame(capTick); },
    controls(on) { controls.classList.toggle('is-on', on); },
    /** Where painting n is now, for the runner. */
    at(n) { const b = works[n].el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; },
    /** The middle of the gap between paintings n and m. */
    gap(n, m) {
      const a = works[n].el.getBoundingClientRect(), b = works[m].el.getBoundingClientRect();
      const mid = (a1, a2, b1, b2) => (a2 < b1 ? (a2 + b1) / 2 : b2 < a1 ? (b2 + a1) / 2 : (a1 + a2 + b1 + b2) / 4);
      return { x: mid(a.left, a.right, b.left, b.right), y: mid(a.top, a.bottom, b.top, b.bottom) };
    },
  };
})();
