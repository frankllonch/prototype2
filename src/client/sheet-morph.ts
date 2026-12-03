import { phone, reduceMotion } from './env.ts';

/** The round button on a sheet, drawn as a move rather than a cut. */
const FLOW_MS = 1000;   // the margin travelling across
/* In and out, like a hand that takes hold of the margin and lets go of it. */
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const ID = 'sheet-morph';
/*
 * The masthead turns a corner, so no piece crosses another: opening, each slides along its own
 * row to its column and only then rises; closing, it comes down first and then slides home.
 * Each leg's share of the whole move, the two overlapping at the corner.
 */
const LEG = 0.56;
/* The button leaves the text's row ahead of the rest, before the growing column reaches it. */
const BUTTON_LEAD = 0.14;
/*
 * A piece that sets in other lines either side has its words walk to their new places, each
 * turning its own corner. When, opening: the name while the lines under it slide clear, the lines
 * once the date has slid clear of them and before it rises beside them. Closing mirrors both.
 */
const WORDS_TITLE: Span = [0.04, 0.5];
const WORDS_LINES: Span = [0.36, 0.7];
const WORD_LEG = 0.6;
/* Where a word's way is not clear, the old setting travels along and gives way to the new instead. */
const FADE_TITLE: Span = [0.1, 0.4];
const FADE_LINES: Span = [0.46, 0.64];
const FROZEN = ['font-size', 'line-height', 'font-weight', 'font-style', 'letter-spacing', 'text-transform', 'white-space', 'padding'] as const;

type Span = readonly [number, number];
const mirrored = ([a, b]: Span): Span => [1 - b, 1 - a];

const ours = (el: Element) => el.getAnimations().filter((a) => a.id === ID);

/** Held at `from`, moved to `to` over a span of the move, held there. */
function between<T extends Keyframe>(from: T, to: T, [a, b]: Span): Keyframe[] {
  return [
    ...(a > 0 ? [{ ...from, offset: 0 }] : []),
    { ...from, offset: a, easing: EASE },
    { ...to, offset: b },
    ...(b < 1 ? [{ ...to, offset: 1 }] : []),
  ];
}
const across = (from: number, to: number, span: Span) => between({ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }, span);
const dropped = (from: number, to: number, span: Span) => between({ translate: `0 ${from}px` }, { translate: `0 ${to}px` }, span);
const down = (from: number, to: number, span: Span) => between({ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }, span);

const fade = (from: number, to: number, [a, b]: Span): Keyframe[] => [
  { opacity: from, offset: 0 }, { opacity: from, offset: a }, { opacity: to, offset: b }, { opacity: to, offset: 1 },
];

/** EASE in numbers, to look ahead along the move: how far along a span's own move the whole move's `t` is. */
function eased(t: number, [a, b]: Span): number {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  const at = (s: number, p1: number, p2: number) => 3 * (1 - s) * (1 - s) * s * p1 + 3 * (1 - s) * s * s * p2 + s * s * s;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (at(mid, 0.65, 0.35) < u) lo = mid; else hi = mid; }
  return at((lo + hi) / 2, 0, 1);
}

/** Every word of a piece, as the letters it is drawn with. */
function words(el: HTMLElement): Range[] {
  const found: Range[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // A name with a hyphen in it can turn the line there, so it counts as two.
    for (const match of (node.nodeValue ?? '').matchAll(/[^\s\-–—/]*[\-–—/]+|[^\s\-–—/]+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      found.push(range);
    }
  }
  return found;
}
const places = (el: HTMLElement) => words(el).map((word) => word.getBoundingClientRect());
/** Where a boxed word's letters stand, measured as `places` measures them. */
const lettered = (word: HTMLElement) => {
  const range = document.createRange();
  range.selectNodeContents(word);
  return range.getBoundingClientRect();
};

/*
 * Each word in a box of its own, which can be moved. Boxed, a line can come out a hair longer and
 * break elsewhere, so the piece is held to the size it had, and every word is then placed from
 * where its box happens to stand (`move`).
 */
const HELD = ['width', 'height', 'flex', 'minWidth', 'maxWidth', 'boxSizing'] as const;
function box(el: HTMLElement, size: DOMRect): HTMLElement[] {
  Object.assign(el.style, {
    width: `${size.width}px`, height: `${size.height}px`, flex: 'none', minWidth: '0', maxWidth: 'none', boxSizing: 'border-box',
  });
  el.setAttribute('data-boxed', '');
  // Last word first: boxing one moves the ends of those after it.
  return words(el).reverse().map((word) => {
    const span = document.createElement('span');
    span.className = 'sheet-word';
    span.style.display = 'inline-block';
    word.surroundContents(span);
    return span;
  }).reverse();
}
function unbox(sheet: HTMLElement): void {
  for (const el of sheet.querySelectorAll<HTMLElement>('[data-boxed]')) {
    for (const span of el.querySelectorAll('.sheet-word')) span.replaceWith(...span.childNodes);
    el.normalize();
    for (const name of HELD) el.style[name] = '';
    el.removeAttribute('data-boxed');
  }
}

/* A text that has been read into goes back to its top first; the move starts from there. */
const HOMING = 'data-homing';
const HOME_MS = (far: number) => Math.min(520, 220 + far * 0.3);
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

export function morphSheet(sheet: HTMLElement, change: () => void): void {
  const prose = sheet.querySelector<HTMLElement>('.sheet-prose');
  const text = sheet.querySelector<HTMLElement>('[data-sheet-text]');
  if (reduceMotion.matches || phone.matches || !prose || !text) {
    change();
    if (text) text.scrollTop = 0;
    return;
  }
  if (sheet.hasAttribute(HOMING)) return;

  const far = text.scrollTop;
  if (far < 1) { move(sheet, prose, text, change); return; }
  // sheet-motion.ts leaves the wheel alone meanwhile, and brings the masthead back as the text rises.
  sheet.setAttribute(HOMING, '');
  const began = performance.now(), lasts = HOME_MS(far);
  const step = (at: number) => {
    const t = Math.min(1, Math.max(0, (at - began) / lasts));
    text.scrollTop = far * (1 - inOut(t));
    if (t < 1) { requestAnimationFrame(step); return; }
    // One more frame, for the masthead to be back at its full size.
    requestAnimationFrame(() => { sheet.removeAttribute(HOMING); move(sheet, prose, text, change); });
  };
  requestAnimationFrame(step);
}

function move(sheet: HTMLElement, prose: HTMLElement, text: HTMLElement, change: () => void): void {
  const stage = sheet.querySelector<HTMLElement>('.sheet-stage');
  const head = sheet.querySelector<HTMLElement>('.sheet-head');
  const held = [...sheet.querySelectorAll<HTMLElement>('.sheet-title, .sheet-lines, .sheet-when, .sheet-more')]
    .filter((el) => !el.matches('.sheet-ghost'));
  const worded = (el: HTMLElement) => !el.matches('.sheet-more');
  const pushed = stage ? [...stage.querySelectorAll<HTMLElement>('.sheet-frame, .sheet-step')] : [];

  // Measured mid-flight too, so a second press turns back from where it is.
  const was = held.map((el) => el.getBoundingClientRect());
  const wasWords = held.map((el) => (worded(el) ? places(el) : []));
  const wasSet = held.map((el) => {
    if (!worded(el)) return null;
    const style = getComputedStyle(el);
    return { copy: el.cloneNode(true) as HTMLElement, set: FROZEN.map((name) => [name, style.getPropertyValue(name)] as const) };
  });
  const wasProse = prose.getBoundingClientRect();
  // How far the photograph has already been pushed, if a press catches it moving.
  const frame = stage?.querySelector<HTMLElement>('.sheet-frame');
  const wasShift = frame ? new DOMMatrix(getComputedStyle(frame).transform).m41 : 0;

  for (const el of [prose, ...held, ...pushed]) for (const a of ours(el)) a.cancel();
  unbox(sheet);
  for (const ghost of sheet.querySelectorAll('.sheet-ghost')) ghost.remove();
  stage?.classList.remove('is-leaving');
  text.style.gridColumn = '';
  if (head) head.style.width = '';

  change();
  const wide = sheet.classList.contains('is-wide-text');
  text.scrollTop = 0;
  for (const el of held) { el.style.translate = ''; el.style.scale = ''; }
  prose.style.maskImage = '';
  prose.style.removeProperty('-webkit-mask-image');
  // The row the button stands under, now and not a frame late (sheets.ts).
  if (head) sheet.style.setProperty('--head-h', `${head.offsetHeight}px`);

  const nowProse = prose.getBoundingClientRect();
  const now = held.map((el) => el.getBoundingClientRect());
  const nowWords = held.map((el) => (worded(el) ? places(el) : []));
  const wasWidth = wasProse.width, nowWidth = nowProse.width;

  const timing: KeyframeAnimationOptions = { id: ID, duration: FLOW_MS, easing: EASE, fill: 'backwards' };
  const legged: KeyframeAnimationOptions = { id: ID, duration: FLOW_MS };
  // Added to the slide, and to whatever the stylesheet already moves a piece by.
  const added: KeyframeAnimationOptions = { ...legged, composite: 'add' };
  const slide: Span = wide ? [0, LEG] : [1 - LEG, 1];
  const rise = (lead = 0): Span => (wide ? [1 - LEG - lead, 1 - lead] : [lead, LEG + lead]);

  // The masthead keeps the measure it is going to while the text's box spans the sheet.
  if (head && !wide) head.style.width = `${head.getBoundingClientRect().width}px`;
  text.style.gridColumn = '1 / -1';
  // The text travels with the masthead above it, as its measure changes.
  const flow = prose.animate([{ width: `${wasWidth}px` }, { width: `${nowWidth}px` }], timing);
  flow.finished.then(() => {
    text.style.gridColumn = '';
    if (head) head.style.width = '';
    unbox(sheet);
  }, () => {});
  const dy = wasProse.top - nowProse.top;
  if (Math.abs(dy) > 0.5) prose.animate(down(dy, 0, rise()), added);

  /*
   * A piece whose words are not all where its own move would put them is set in other lines than
   * it was. Each word's way to its new place is worked out, and looked along before anything moves.
   */
  const shift = held.map((_, i) => [was[i]!.left - now[i]!.left, was[i]!.top - now[i]!.top] as const);
  const turn = (el: HTMLElement, title: Span, lines: Span): Span => {
    const span = el.matches('.sheet-title') ? title : lines;
    return wide ? span : mirrored(span);
  };
  interface Way { readonly at: DOMRect; readonly x: readonly [number, Span]; readonly y: readonly [number, Span] }
  const ways = held.map((el, i): Way[] | null => {
    const from = wasWords[i]!, to = nowWords[i]!, [x, y] = shift[i]!;
    if (!from.length || from.length !== to.length) return null;
    const stray = from.map((word, n) => [word.left - to[n]!.left - x, word.top - to[n]!.top - y] as const);
    if (stray.every(([sx, sy]) => Math.abs(sx) < 0.75 && Math.abs(sy) < 0.75)) return null;
    const [start, end] = turn(el, WORDS_TITLE, WORDS_LINES);
    const part = (end - start) * WORD_LEG;
    const first: Span = [start, start + part], second: Span = [end - part, end];
    return stray.map(([sx, sy], n) => {
      // Onto a lower line: down, then along it. Onto a higher one: along, then up.
      const turns = Math.abs(sy) > 0.5, falls = sy < 0;
      return { at: to[n]!, x: [sx, turns ? (falls ? second : first) : [start, end]], y: [sy, falls ? first : second] };
    });
  });

  /* Where everything is at one moment of the move, a little inside its line's height. */
  const whole = (i: number): Span => rise(worded(held[i]!) ? 0 : BUTTON_LEAD);
  const placed = (t: number) => held.map((_, i) => {
    const [x, y] = shift[i]!;
    const px = x * (1 - eased(t, slide)), py = y * (1 - eased(t, whole(i)));
    const each = ways[i]
      ? ways[i]!.map((way) => [way.at, way.x[0] * (1 - eased(t, way.x[1])), way.y[0] * (1 - eased(t, way.y[1]))] as const)
      : (nowWords[i]!.length ? nowWords[i]! : [now[i]!]).map((at) => [at, 0, 0] as const);
    return each.map(([at, wx, wy]) => {
      const slack = worded(held[i]!) ? at.height : 0;
      return [at.left + px + wx, at.top + py + wy + slack * 0.2, at.right + px + wx, at.bottom + py + wy - slack * 0.14] as const;
    });
  });
  const clear = held.map(() => true);
  for (let step = 0; step <= 60 && ways.some((way, i) => way && clear[i]); step++) {
    const all = placed(step / 60);
    all.forEach((mine, i) => {
      if (!ways[i] || !clear[i]) return;
      clear[i] = mine.every((a, n) => all.every((theirs, j) => theirs.every((b, m) => (i === j && m <= n)
        || Math.min(a[2], b[2]) - Math.max(a[0], b[0]) < 1.5 || Math.min(a[3], b[3]) - Math.max(a[1], b[1]) < 1.5)));
    });
  }

  // Boxed before anything moves, and each word placed from where its box stands.
  const walking = held.map((el, i) => (ways[i] && clear[i] ? box(el, now[i]!).map((word, n) => {
    const stands = lettered(word), to = nowWords[i]![n]!, way = ways[i]![n]!;
    return { word, way, rest: [to.left - stands.left, to.top - stands.top] as const };
  }) : null));

  const origin = sheet.getBoundingClientRect();
  held.forEach((el, i) => {
    if (!was[i]!.width || !now[i]!.width) return;
    const [x, y] = shift[i]!;
    const moved = (piece: HTMLElement) => {
      if (Math.abs(x) > 0.5) piece.animate(across(x, 0, slide), legged);
      if (Math.abs(y) > 0.5) piece.animate(down(y, 0, whole(i)), added);
    };
    moved(el);

    for (const { word, way, rest } of walking[i] ?? []) {
      // Each on a property of its own: both stay on to the end, and neither is dropped for the other.
      word.animate(across(rest[0] + way.x[0], rest[0], way.x[1]), { ...legged, fill: 'forwards' });
      word.animate(dropped(rest[1] + way.y[0], rest[1], way.y[1]), { ...legged, fill: 'forwards' });
    }
    if (!ways[i] || walking[i] || !wasSet[i]) return;

    const { copy, set } = wasSet[i]!;
    const during = turn(el, FADE_TITLE, FADE_LINES);
    copy.classList.add('sheet-ghost');
    copy.setAttribute('aria-hidden', 'true');
    for (const [name, value] of set) copy.style.setProperty(name, value);
    Object.assign(copy.style, {
      position: 'absolute', left: `${now[i]!.left - origin.left}px`, top: `${now[i]!.top - origin.top}px`,
      width: `${was[i]!.width}px`, minWidth: '0', maxWidth: 'none', margin: '0', boxSizing: 'border-box',
      translate: '', scale: '', pointerEvents: 'none', zIndex: '2',
    });
    sheet.append(copy);
    moved(copy);
    copy.animate(fade(1, 0, during), { ...legged, fill: 'forwards' }).finished.then(() => copy.remove(), () => copy.remove());
    el.animate(fade(0, 1, during), legged);
  });

  if (!stage) return;
  /*
   * The photograph is pushed: it travels right exactly as far, as fast and on
   * the same curve as the text's right edge, so the growing column shoves it off
   * the sheet, and a narrowing one draws it back in behind its edge.
   */
  const push = nowWidth - wasWidth;
  /*
   * What moves is the photograph and its arrows, each on its own, rather than
   * the stage that holds them: a moved stage would be a group of its own, and
   * the arrows, drawn as the difference of what is under them, would then have
   * nothing under them but the empty stage and go white on the paper.
   */
  if (wide) {
    // Kept on screen (07-sheet.css, `.is-leaving`) until it has left it.
    stage.classList.add('is-leaving');
    const runs = pushed.map((el) => el.animate(
      [{ transform: `translateX(${wasShift}px)` }, { transform: `translateX(${wasShift + push}px)` }],
      { ...timing, fill: 'forwards' },
    ));
    Promise.all(runs.map((a) => a.finished)).then(() => {
      stage.classList.remove('is-leaving');
      for (const a of runs) a.cancel();
    }, () => {});
  } else {
    // Back from wherever it was: off the right edge, or part way out.
    const from = wasShift || -push;
    for (const el of pushed) el.animate([{ transform: `translateX(${from}px)` }, { transform: 'none' }], timing);
  }
}
