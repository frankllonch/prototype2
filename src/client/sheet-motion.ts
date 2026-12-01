/**
 * EXPLORATORY: scroll-driven motion on the sheets, with a panel of knobs to try it by hand.
 * Nothing is revealed: everything is on the sheet from the start, and only how it travels while
 * the text is scrolled changes. Computers only; a phone keeps the sheet as it is.
 */
import { phone } from './env.ts';

type Snap = 'off' | 'gentle' | 'firm' | 'step';
type Follow = 'off' | 'fade' | 'strip';
interface Head { speed: number; x: number; size: number; weight: number }
interface Cfg {
  glide: number;
  snap: Snap;
  title: Head;
  meta: Head;
  text: { stretch: number; lean: number; under: 'cut' | 'fade' | 'over' };
  photo: { rise: number; x: number; size: number; turn: number; weight: number; follow: Follow };
}

const head = (over: Partial<Head> = {}): Head => ({ speed: 1, x: 0, size: 1, weight: 0, ...over });
const make = (over: {
  glide?: number; snap?: Snap; title?: Partial<Head>; meta?: Partial<Head>;
  text?: Partial<Cfg['text']>; photo?: Partial<Cfg['photo']>;
} = {}): Cfg => ({
  glide: over.glide ?? 0,
  snap: over.snap ?? 'off',
  title: head(over.title),
  meta: head(over.meta),
  text: { stretch: 0, lean: 0, under: 'cut', ...over.text },
  photo: { rise: 0, x: 0, size: 1, turn: 0, weight: 0, follow: 'off', ...over.photo },
});

const PRESETS: Record<string, () => Cfg> = {
  'Frank\u2019s pick': () => make({ glide: 0.5, title: { speed: 0.6, size: 0.78 }, meta: { speed: 0.75, size: 0.9 }, photo: { weight: 0.5 } }),
  'Still': () => make(),
  'Parallax': () => make({ glide: 0.5, title: { speed: 0.55 }, meta: { speed: 0.8 }, photo: { rise: 90, weight: 0.5 } }),
  'Pinned masthead': () => make({ glide: 0.4, title: { speed: 0, size: 0.72 }, meta: { speed: 0 }, photo: { size: 1.06, weight: 0.4 } }),
  'Filmstrip': () => make({ glide: 0.55, title: { speed: 0 }, meta: { speed: 0 }, photo: { follow: 'strip', weight: 0.45 } }),
  'Crossfade': () => make({ glide: 0.4, title: { speed: 0 }, meta: { speed: 0.5 }, photo: { follow: 'fade', size: 1.08, rise: 30, weight: 0.5 } }),
  'Drift': () => make({ glide: 0.5, title: { speed: 0.7, x: 0.15, weight: 0.3 }, meta: { speed: 0.9, x: -0.06, weight: 0.5 }, photo: { rise: 40, x: -60, turn: -2, weight: 0.6 } }),
  'Elastic': () => make({ glide: 0.7, title: { weight: 0.5 }, meta: { weight: 0.7 }, text: { stretch: 0.6, lean: 0.3 }, photo: { rise: 30, weight: 0.8 } }),
  'Stepped': () => make({ snap: 'step', title: { speed: 0 }, meta: { speed: 0 }, photo: { follow: 'fade' } }),
  'Heavy': () => make({ glide: 0.9, title: { speed: 0.8, weight: 0.8 }, meta: { weight: 0.85 }, text: { stretch: 0.3 }, photo: { rise: 60, size: 1.05, weight: 0.9 } }),
};

const PICK = 'Frank\u2019s pick';
const KEY = 'sheet-motion';
const STILL = make();
/** With the text given the whole sheet (the round button), the sheet is as it always was. */
const eff = (s: Sheet): Cfg => (s.sheet.classList.contains('is-wide-text') ? STILL : cfg);
let cfg: Cfg = load();

function load(): Cfg {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Parameters<typeof make>[0] | null;
    return saved ? make(saved) : PRESETS[PICK]!();
  } catch { return PRESETS[PICK]!(); }
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* private window */ } };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** A weight of 0 follows at once; 1 trails a long way behind. Per frame, whatever the frame rate. */
const follow = (weight: number, frames: number) => 1 - Math.pow(weight * 0.94, frames);

interface Sheet {
  sheet: HTMLElement;
  panel: HTMLElement;
  text: HTMLElement;
  title: HTMLElement | null;
  meta: HTMLElement[];
  prose: HTMLElement | null;
  paras: HTMLElement[];
  stage: HTMLElement | null;
  frame: HTMLElement | null;
  figures: HTMLElement[];
  /* The scroll as each part sees it, trailing by its own weight. */
  at: { title: number; meta: number; photo: number };
  cur: number;       // where the driver has the text
  target: number;    // where it is taking it
  driving: boolean;
  last: number;      // the scroll a frame ago, for the speed
  speed: number;
  wheelAt: number;
  idleAt: number;
  shown: number;
  dirty: boolean;
}

const sheets: Sheet[] = [];

function setUp(el: HTMLElement): Sheet | null {
  const panel = el.closest<HTMLElement>('[data-panel]');
  const text = el.querySelector<HTMLElement>('[data-sheet-text]');
  if (!panel || !text) return null;
  const prose = el.querySelector<HTMLElement>('.sheet-prose');
  const stage = el.querySelector<HTMLElement>('.sheet-stage');
  const s: Sheet = {
    sheet: el, panel, text, prose, stage,
    title: el.querySelector<HTMLElement>('.sheet-title'),
    meta: [...el.querySelectorAll<HTMLElement>('.sheet-lines, .sheet-when')],
    paras: prose ? [...prose.children] as HTMLElement[] : [],
    frame: stage?.querySelector<HTMLElement>('.sheet-frame') ?? null,
    figures: stage ? [...stage.querySelectorAll<HTMLElement>('.sheet-figure')] : [],
    at: { title: 0, meta: 0, photo: 0 },
    cur: 0, target: 0, driving: false, last: 0, speed: 0, wheelAt: 0, idleAt: 0, shown: -1, dirty: false,
  };

  const max = () => Math.max(0, text.scrollHeight - text.clientHeight);
  const go = (to: number) => { s.target = clamp(to, 0, max()); s.cur = text.scrollTop; s.driving = true; };

  /* The wheel, when the glide or the stepping has it. Ahead of sheets.ts, which otherwise moves the text. */
  panel.addEventListener('wheel', (event) => {
    if (phone.matches || (!eff(s).glide && eff(s).snap !== 'step')) return;
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    event.stopPropagation();
    const now = performance.now();
    if (eff(s).snap === 'step') {
      // One gesture, one paragraph: a trackpad's long tail of wheels is the same gesture.
      const busy = s.driving || now - s.wheelAt < 160;
      s.wheelAt = now;
      if (busy) return;
      const here = text.scrollTop, stops = anchors(s);
      const next = event.deltaY > 0 ? stops.find((y) => y > here + 2) : [...stops].reverse().find((y) => y < here - 2);
      if (next !== undefined) go(next);
      return;
    }
    s.wheelAt = now;
    const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? text.clientHeight : 1;
    go((s.driving ? s.target : text.scrollTop) + event.deltaY * unit);
  }, { passive: false, capture: true });

  /* With the photographs following the scroll, the arrows move the text to the next one's place. */
  el.addEventListener('click', (event) => {
    const step = (event.target as Element).closest<HTMLElement>('[data-figure-step]');
    if (!step || phone.matches || eff(s).photo.follow === 'off' || s.figures.length < 2 || !max()) return;
    event.preventDefault();
    event.stopPropagation();
    const n = s.figures.length - 1;
    const to = Math.round((text.scrollTop / max()) * n) + Number(step.dataset.figureStep);
    go((((to % (n + 1)) + n + 1) % (n + 1)) / n * max());
  }, true);

  panel.addEventListener('panelopen', () => { s.cur = s.target = s.last = 0; s.at = { title: 0, meta: 0, photo: 0 }; s.driving = false; });
  return s;
}

/** Where the text may come to rest: each paragraph's top on the line the first one starts from. */
function anchors(s: Sheet): number[] {
  const max = Math.max(0, s.text.scrollHeight - s.text.clientHeight);
  const pinned = eff(s).title.speed < 0.05 || eff(s).meta.speed < 0.05;
  const line = pinned && s.prose ? s.prose.offsetTop - s.text.offsetTop : 56;
  const tops = s.paras.map((p) => clamp(p.offsetTop - s.text.offsetTop - line, 0, max));
  return [...new Set([0, ...tops, max])].sort((a, b) => a - b);
}

function frame(s: Sheet, frames: number, now: number): void {
  const { text } = s;
  const max = Math.max(0, text.scrollHeight - text.clientHeight);

  /* The driver: the glide, a step, a snap. Anything else that scrolls the text takes over from it. */
  if (s.driving) {
    const k = eff(s).snap === 'step' && !eff(s).glide ? 0.1 : 1 - eff(s).glide * 0.93;
    s.cur += (s.target - s.cur) * (1 - Math.pow(1 - Math.min(k, 0.5), frames));
    if (Math.abs(s.target - s.cur) < 0.4) { s.cur = s.target; s.driving = false; }
    text.scrollTop = s.cur;
  }
  const y = text.scrollTop;
  const moved = y - s.last;
  s.last = y;
  s.speed += (moved / frames - s.speed) * 0.2;
  if (Math.abs(moved) > 0.2) s.idleAt = now;

  /* Coming to rest on a paragraph, once the hand has left the wheel. */
  if ((eff(s).snap === 'gentle' || eff(s).snap === 'firm') && !s.driving && now - s.idleAt > 140 && now - s.idleAt < 400) {
    const near = anchors(s).reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a), 0);
    const far = Math.abs(near - y);
    if (far > 1 && (eff(s).snap === 'firm' || far < 110)) { s.target = near; s.cur = y; s.driving = true; }
  }

  s.at.title += (y - s.at.title) * follow(eff(s).title.weight, frames);
  s.at.meta += (y - s.at.meta) * follow(eff(s).meta.weight, frames);
  s.at.photo += (y - s.at.photo) * follow(eff(s).photo.weight, frames);

  /* The masthead. Each piece keeps its own pace; at speed 0 it holds where it stands. */
  const place = (el: HTMLElement, h: Head, at: number) => {
    const ty = y - h.speed * at, tx = h.x * at;
    const scale = 1 + (h.size - 1) * clamp(at / 300, 0, 1);
    el.style.translate = Math.abs(ty) > 0.05 || Math.abs(tx) > 0.05 ? `${tx.toFixed(2)}px ${ty.toFixed(2)}px` : '';
    el.style.scale = Math.abs(scale - 1) > 0.001 ? scale.toFixed(4) : '';
    el.style.transformOrigin = 'left top';
  };
  if (s.title) place(s.title, eff(s).title, s.at.title);
  for (const el of s.meta) place(el, eff(s).meta, s.at.meta);

  /* The text gives way under whatever of the masthead is still standing over it. */
  if (s.prose) {
    const held = [s.title, ...s.meta].filter((el): el is HTMLElement => !!el && !!el.style.translate);
    const top = s.prose.getBoundingClientRect().top;
    const under = eff(s).text.under;
    const cut = under !== 'over' && held.length && y > 1 ? Math.max(...held.map((el) => el.getBoundingClientRect().bottom)) - top + 10 : 0;
    const mask = cut > 0 ? `linear-gradient(to bottom, transparent ${cut.toFixed(1)}px, #000 ${(cut + (under === 'fade' ? 28 : 0)).toFixed(1)}px)` : '';
    s.prose.style.maskImage = mask;
    s.prose.style.setProperty('-webkit-mask-image', mask);

    /* The paragraphs open out from the middle of the screen with the speed, and lean with it. */
    const v = clamp(s.speed, -60, 60);
    const mid = text.clientHeight / 2;
    for (const p of s.paras) {
      const rel = clamp((p.offsetTop - text.offsetTop + p.offsetHeight / 2 - y - mid) / text.clientHeight, -1.5, 1.5);
      const off = eff(s).text.stretch ? clamp(v * eff(s).text.stretch * 1.6 * rel, -80, 80) : 0;
      p.style.translate = Math.abs(off) > 0.05 ? `0 ${off.toFixed(2)}px` : '';
    }
    const lean = eff(s).text.lean ? clamp(v * eff(s).text.lean * 0.12, -4, 4) : 0;
    s.prose.style.transform = Math.abs(lean) > 0.01 ? `skewY(${lean.toFixed(3)}deg)` : '';
    s.prose.style.transformOrigin = 'left center';
  }

  /* The photograph. */
  if (s.frame && s.stage) {
    const p = max ? s.at.photo / max : 0;
    const c = eff(s).photo;
    const tx = c.x * p, ty = -c.rise * p, scale = 1 + (c.size - 1) * p, turn = c.turn * p;
    s.frame.style.translate = Math.abs(tx) > 0.05 || Math.abs(ty) > 0.05 ? `${tx.toFixed(2)}px ${ty.toFixed(2)}px` : '';
    s.frame.style.scale = Math.abs(scale - 1) > 0.0005 ? scale.toFixed(4) : '';
    s.frame.style.rotate = Math.abs(turn) > 0.005 ? `${turn.toFixed(3)}deg` : '';

    const n = s.figures.length - 1;
    const strip = c.follow === 'strip' && n > 0 && max > 0;
    s.stage.classList.toggle('is-strip', strip);
    if (strip) {
      const pitch = s.frame.offsetHeight + 48;
      s.figures.forEach((f, i) => { f.style.translate = `0 ${((i - p * n) * pitch).toFixed(2)}px`; });
      s.dirty = true;
    } else if (s.dirty) {
      for (const f of s.figures) f.style.translate = '';
      s.dirty = false;
    }
    if (c.follow !== 'off' && n > 0 && max > 0) {
      const index = Math.round(clamp(p, 0, 1) * n);
      if (index !== s.shown) {
        s.shown = index;
        s.stage.dispatchEvent(new CustomEvent('figureshow', { detail: index }));
      }
    } else s.shown = -1;
  }
}

/* ------------------------------------------------------------------ the panel of knobs */

type Path = [keyof Cfg] | [keyof Cfg, string];
interface Knob { label: string; path: Path; min: number; max: number; step: number; hint: string }
interface Choice { label: string; path: Path; options: [string, string][]; hint: string }

const headKnobs = (part: 'title' | 'meta'): Knob[] => [
  { label: 'Speed', path: [part, 'speed'], min: 0, max: 1.6, step: 0.05, hint: '1 moves with the text, 0 stays pinned, above 1 leaves faster' },
  { label: 'Sideways', path: [part, 'x'], min: -0.5, max: 0.5, step: 0.01, hint: 'drifts left or right as you scroll' },
  { label: 'Size', path: [part, 'size'], min: 0.5, max: 1.5, step: 0.01, hint: 'shrinks or grows over the first stretch of scroll' },
  { label: 'Weight', path: [part, 'weight'], min: 0, max: 1, step: 0.01, hint: 'how far it trails behind and catches up' },
];
const GROUPS: [string, (Knob | Choice)[]][] = [
  ['Scroll', [
    { label: 'Glide', path: ['glide'], min: 0, max: 1, step: 0.01, hint: 'inertia on the wheel; 0 is the browser’s own scroll' },
    { label: 'Snap', path: ['snap'], options: [['off', 'Off'], ['gentle', 'Gentle'], ['firm', 'Firm'], ['step', 'One paragraph per scroll']], hint: 'where the text comes to rest' },
  ]],
  ['Title', headKnobs('title')],
  ['Address and dates', headKnobs('meta')],
  ['Text', [
    { label: 'Meeting', path: ['text', 'under'], options: [['cut', 'Clean cut under the masthead'], ['fade', 'Fades out under it'], ['over', 'Passes over it']], hint: 'what the text does where it reaches the title and dates' },
    { label: 'Stretch', path: ['text', 'stretch'], min: 0, max: 1.5, step: 0.01, hint: 'paragraphs open apart while moving, close when it stops' },
    { label: 'Lean', path: ['text', 'lean'], min: 0, max: 1, step: 0.01, hint: 'the column tilts with the speed' },
  ]],
  ['Photograph', [
    { label: 'Photos', path: ['photo', 'follow'], options: [['off', 'Arrows only'], ['fade', 'Change with the scroll'], ['strip', 'Filmstrip past the text']], hint: 'whether scrolling turns the photographs' },
    { label: 'Rise', path: ['photo', 'rise'], min: -250, max: 250, step: 1, hint: 'travels up (or down) across the whole scroll, px' },
    { label: 'Sideways', path: ['photo', 'x'], min: -250, max: 250, step: 1, hint: 'travels left or right across the whole scroll, px' },
    { label: 'Size', path: ['photo', 'size'], min: 0.7, max: 1.4, step: 0.005, hint: 'its size at the end of the text' },
    { label: 'Turn', path: ['photo', 'turn'], min: -8, max: 8, step: 0.1, hint: 'degrees of rotation at the end of the text' },
    { label: 'Weight', path: ['photo', 'weight'], min: 0, max: 1, step: 0.01, hint: 'how far it trails behind and catches up' },
  ]],
];

const read = (path: Path): number | string =>
  path.length === 1 ? cfg[path[0]] as number | string : (cfg[path[0]] as unknown as Record<string, number | string>)[path[1]]!;
const write = (path: Path, value: number | string) => {
  if (path.length === 1) (cfg as unknown as Record<string, unknown>)[path[0]] = value;
  else (cfg[path[0]] as unknown as Record<string, unknown>)[path[1]] = value;
  save();
};

const CSS = `
.sheet .is-live.is-strip .sheet-figure { opacity: 1; transition: none; }
.sm { position: fixed; z-index: 2000; top: 64px; right: 12px; width: 268px; max-height: calc(100vh - 80px);
  overflow: auto; overscroll-behavior: contain; background: rgba(255,255,255,.94); color: #111; border: 1px solid #111;
  font: 11px/1.35 ui-sans-serif, system-ui, sans-serif; letter-spacing: 0; text-transform: none; backdrop-filter: blur(6px); }
.sm[hidden] { display: none; }
.sm.is-left { right: auto; left: 12px; }
.sm * { box-sizing: border-box; font: inherit; color: inherit; cursor: auto; }
.sm-bar { display: flex; gap: 6px; align-items: center; padding: 6px 8px; border-bottom: 1px solid #111; position: sticky; top: 0; background: #fff; z-index: 1; }
.sm-bar b { flex: 1; font-weight: 600; }
.sm button { border: 1px solid #111; background: #fff; padding: 2px 6px; border-radius: 0; cursor: pointer; }
.sm button:hover, .sm button.is-on { background: #111; color: #fff; }
.sm.is-shut { width: auto; }
.sm.is-shut > :not(.sm-bar), .sm.is-shut .sm-bar > :not(.sm-fold) { display: none; }
.sm.is-shut .sm-bar { border: 0; }
.sm-presets { display: flex; flex-wrap: wrap; gap: 4px; padding: 8px; border-bottom: 1px solid #111; }
.sm h4 { margin: 0; padding: 8px 8px 2px; font-weight: 600; text-transform: uppercase; font-size: 10px; letter-spacing: .06em; }
.sm label { display: grid; grid-template-columns: 62px 1fr 38px; gap: 6px; align-items: center; padding: 2px 8px; }
.sm label.is-choice { grid-template-columns: 62px 1fr; }
.sm input[type=range] { width: 100%; margin: 0; accent-color: #111; }
.sm select { width: 100%; border: 1px solid #111; background: #fff; padding: 1px 2px; }
.sm output { text-align: right; font-variant-numeric: tabular-nums; }
.sm-note { padding: 8px; color: #555; border-top: 1px solid #111; margin-top: 8px; }
`;

function buildPanel(): HTMLElement {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const box = document.createElement('aside');
  box.className = 'sm';
  box.setAttribute('aria-label', 'Scroll motion');
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  const refresh: (() => void)[] = [];
  const sync = () => { for (const r of refresh) r(); };

  const bar = el('div', 'sm-bar');
  const fold = el('button', 'sm-fold', 'Motion');
  fold.title = 'Hide or show the knobs (M)';
  const shut = () => box.classList.toggle('is-shut');
  fold.onclick = shut;
  const side = el('button', '', '⇄');
  side.title = 'Move to the other side';
  side.onclick = () => box.classList.toggle('is-left');
  const copy = el('button', '', 'Copy');
  copy.title = 'Copy these settings, to paste back to Claude';
  copy.onclick = () => {
    void navigator.clipboard?.writeText(JSON.stringify(cfg)).then(() => {
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy'; }, 1200);
    });
  };
  bar.append(fold, el('b', '', ''), copy, side);
  box.append(bar);

  const presets = el('div', 'sm-presets');
  for (const name of Object.keys(PRESETS)) {
    const b = el('button', '', name);
    b.onclick = () => { cfg = PRESETS[name]!(); save(); sync(); };
    refresh.push(() => b.classList.toggle('is-on', JSON.stringify(PRESETS[name]!()) === JSON.stringify(cfg)));
    presets.append(b);
  }
  box.append(presets);

  for (const [title, knobs] of GROUPS) {
    box.append(el('h4', '', title));
    for (const knob of knobs) {
      const row = el('label', 'options' in knob ? 'is-choice' : '');
      row.title = knob.hint;
      row.append(el('span', '', knob.label));
      if ('options' in knob) {
        const select = el('select');
        for (const [value, label] of knob.options) {
          const o = el('option', '', label);
          o.value = value;
          select.append(o);
        }
        select.onchange = () => { write(knob.path, select.value); sync(); };
        refresh.push(() => { select.value = String(read(knob.path)); });
        row.append(select);
      } else {
        const input = el('input');
        input.type = 'range';
        input.min = String(knob.min); input.max = String(knob.max); input.step = String(knob.step);
        const out = el('output');
        input.oninput = () => { write(knob.path, Number(input.value)); sync(); };
        refresh.push(() => { input.value = String(read(knob.path)); out.textContent = String(Number(read(knob.path))); });
        row.append(input, out);
      }
      box.append(row);
    }
  }
  box.append(el('p', 'sm-note', 'Scroll the text to see it. Hover a knob for what it does. Settings are kept in this browser; Copy puts them on the clipboard.'));
  sync();

  document.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'm' || event.metaKey || event.ctrlKey || event.altKey || box.hidden) return;
    if ((event.target as Element | null)?.closest?.('input, textarea, select')) return;
    shut();
  });
  document.body.append(box);
  return box;
}

export function initSheetMotion(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-sheet]')) {
    const s = setUp(el);
    if (s) sheets.push(s);
  }
  if (!sheets.length) return;
  const box = buildPanel();
  let then = performance.now();
  const tick = (now: number) => {
    const frames = clamp((now - then) / 16.667, 0.25, 4);
    then = now;
    const open = phone.matches ? undefined : sheets.find((s) => s.panel.classList.contains('is-open'));
    box.hidden = !open;
    if (open) frame(open, frames, now);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
