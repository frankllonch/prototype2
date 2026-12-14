import { phone, reduceMotion, targetElement, viewH } from './env.ts';
import { coasting, glide, wheelSpeed } from './glide.ts';
import { CAP, MOTION, PACE, SCATTER, SCATTER_PHONE, WATER, scrollSpan, seeded } from './pile.ts';
import { arrived } from './arrive.ts';
import { freeThumb, holdThumb, moveThumb } from './scrollbar.ts';

/**
 * The opening: every painting gathered into one pile in the middle of the
 * screen, dispersing into the grid as you scroll — and gathering back into it
 * when you scroll up again.
 */
/* The opening's settings live in client/pile.ts. */
export const SCROLL_SPAN = scrollSpan();
/** Where a glide into the gallery lands: a little past the opening's end, as a whole pixel short of it leaves the grid unsettled. */
export const gridAt = (): number => Math.ceil(viewH() * SCROLL_SPAN) + 8;
/** Where the page ends while the opening runs: it cannot be scrolled past until the paintings are in. */
const wallAt = (h: number): number => Math.ceil(h * SCROLL_SPAN) + Math.max(8, Math.round(h * PACE.slack));
const WATCHDOG = 4000;      // ms: if the pile cannot be measured by now, show the grid
/** ms: the longest the opening holds the scroll while its paintings arrive. */
const HOLD_MAX = 6000;
/** ms: the stretch of wheel events one speed is taken over at the wall. */
const TIDE = 120;
/** px per ms: wheel events slower than this at the wall are never taken for a hand. */
const TRICKLE = 0.2;
/** Safari's sharp pile: how much bigger than its tile a painting must be shown for it to count, and how many are sharpened a frame. */
const SHARP = { over: 1.05, each: 2 };
/** ms: Safari, the way back to the pile: how long a painting still off the window goes before its file is read again. */
const AHEAD = 500;
/** On a phone: the least room, in px, between a painting of the pile and the window's top and sides; and how much of its speed one keeps as it bounces off them. */
const EDGE = 6;
const BOUNCE = 0.6;

/* THE HOLD — the opening does not scroll until its paintings have arrived; `pileReady` resolves when it may. */
let freed: () => void = () => undefined;
export const pileReady = new Promise<void>((resolve) => { freed = resolve; });

/* WebKit — Safari, and every browser on iOS. */
const webkit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent)
  || /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);

/** A painting's place in the grid (tx, ty, w, h), and its start: scale, offset from the centre, whether it is shown, its wait. */
interface Target { tx: number; ty: number; w: number; h: number; s: number; ox: number; oy: number; shown: boolean; delay: number }
/** Where the water has carried a painting from its starting place, and how fast it is going. */
interface Drift { x: number; y: number; vx: number; vy: number; phase: number }
/** The grid's place in the flow (top on the page, left, width), the page's whole height, and the height the runway takes while the opening runs. */
interface Stage { top: number; left: number; width: number; whole: number; run: number }

export function initStack(): void {
  const grid = document.querySelector<HTMLElement>('[data-stack]');
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  const root = document.documentElement;

  // Pages without a pile (exhibitions, commissioned) must not wait for one.
  if (!grid || !hero) { freed(); reveal(); return; }

  // Safari's own layers for the paintings a chosen year pushes back (01-grid.css, .is-webkit).
  if (webkit) grid.classList.add('is-webkit');

  // The opening holds the newest CAP.most paintings (fewer on a phone); the older ones are only in the grid below it.
  const cap = phone.matches ? SCATTER_PHONE : CAP;
  const every = [...grid.querySelectorAll<HTMLElement>('.tile')];
  const tiles = every.slice(0, cap.most);
  for (const tile of every.slice(cap.most)) tile.classList.add('is-after');
  // A phone has the same opening, unfolding into its two columns (05-artwork.css).
  if (!tiles.length || reduceMotion.matches) { freed(); hero.remove(); reveal(); return; }

  /* Coming back from a painting: the grid at once, where the reader left it, and the pile still above it. */
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const returning = entry?.type === 'back_forward';

  if (!returning) root.classList.add('stack-running');

  /*
   * Every painting of the opening is on the window at once, so its picture is
   * fetched now rather than as it nears the screen. The older ones below wait for the reader.
   */
  for (const tile of tiles) { const img = tile.querySelector('img'); if (img) img.loading = 'eager'; }

  /*
   * The pile only makes sense from the top of the page, so the browser is told
   * not to restore a scroll on this arrival.
   */
  if (!returning) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
  }

  /*
   * What is moved is the picture inside each tile: writing to the tile itself has the browser
   * restyle its child as well, twice the work per painting per frame.
   */
  const pictureOf = new Map(tiles.map((tile) => [tile, tile.querySelector<HTMLElement>('picture') ?? tile]));
  let targets: Target[] = [];
  let live: HTMLElement[] = [];
  let pictures: HTMLElement[] = [];
  let imgs: (HTMLImageElement | null)[] = [];
  let frame = 0;
  let measured = false;
  /** Set once the pile has been given up on; it never runs again. */
  let disabled = false;
  /** Whether the grid was fully settled on the previous frame. */
  let settled = returning;
  /** Whether the tiles carry their pile order; it never changes mid-motion. */
  let ordered = false;
  /** The pending release of the tiles' layers once the grid has come to rest. */
  let unlayer = 0;
  /** Whether the grid may have changed shape since the targets were taken. */
  let stale = true;
  /** What each live tile last had written, so a frame only touches the ones that changed. */
  let drawn: string[] = [];
  let away: boolean[] = [];

  /*
   * THE STAGE — while the opening runs the grid holds to the window and only this script moves it,
   * so nothing drawn depends on the browser's scroll and the script agreeing in the same frame.
   * The page ends at the wall meanwhile (the runway's height), and goes back into the flow, where
   * it stands, the moment the paintings are in.
   */
  let stage: Stage = { top: 0, left: 0, width: 0, whole: 0, run: 0 };
  let pinned = false;
  /** Where the grid was last put on the window. */
  let placed = NaN;
  /** Puts the pinned grid where the flow would have it at this scroll, on a whole pixel; returns the scroll it stands at. */
  const place = (scroll: number): number => {
    if (!pinned) return scroll;
    const dpr = window.devicePixelRatio || 1;
    const at = Math.round((stage.top - scroll) * dpr) / dpr;
    if (at !== placed) {
      placed = at;
      grid.style.transform = `translate3d(0, ${at}px, 0)`;
    }
    return stage.top - at;
  };
  const pin = (scroll: number) => {
    if (pinned || !measured) return;
    pinned = true;
    root.classList.add('stack-pinned');
    grid.style.left = `${stage.left}px`;
    grid.style.width = `${stage.width}px`;
    hero.style.height = `${stage.run}px`;
    holdThumb(stage.whole, scroll);
    layer();
    place(Math.max(scroll + lead, Math.min(unfold * viewH() * SCROLL_SPAN, stood)));
  };
  const unpin = () => {
    if (!pinned) return;
    pinned = false;
    placed = NaN;
    root.classList.remove('stack-pinned');
    grid.style.transform = '';
    grid.style.left = '';
    grid.style.width = '';
    hero.style.height = '';
    freeThumb();
  };

  /*
   * THE PACE (client/pile.ts) — how far the unfold has got: 0 the pile, 1 the grid. It follows the
   * scroll, eased, and never faster than `fastest` allows: a hard scroll cannot rush the paintings.
   */
  let unfold = returning ? 1 : 0;
  let pace = 0;
  let pacedAt = 0;
  /** The scroll and the time of the frame before, for the speed the grid is left at. */
  let seen = { scroll: 0, at: 0 };
  /** Where the grid stood when it last left the flow: on the way back up it starts from there. */
  let stood = Infinity;
  /** A back/forward arrival that has not been drawn yet: its pile is shown as the scroll has it, at once. */
  let unseen = returning;
  /** How far ahead of the script Safari has already drawn the page as the grid leaves the flow; it runs out over a few frames. */
  let lead = 0;
  /** The painting the keys reached while the pile was up. */
  let reached: Element | null = null;

  /*
   * THE WALL — a flick that reaches the page's temporary end is spent there: what is left of its
   * coasting does not carry the page on by itself once the paintings are in. A new push does.
   */
  let walled = false;
  let spent = 0;
  /** The slowest the coasting has been since the wall: a push only runs down, so anything quicker is a hand. */
  let ebb = Infinity;
  /** The wheel's last three speeds at the wall: the middle one is read, so one mistimed event is not taken for a hand. */
  const pulse = [0, 0, 0];
  let beat = 0;
  /** What the wheel sent in this stretch of time and the two before it, in px per ms: a hand keeps its speed, a push loses it. */
  const tide = { sum: 0, since: 0, last: 0, before: 0 };
  const unwall = () => {
    if (!walled) return;
    walled = false;
    ebb = Infinity;
    beat = 0;
    tide.sum = tide.since = tide.last = tide.before = 0;
    window.clearTimeout(spent);
    window.removeEventListener('wheel', spend);
  };
  function spend(event: WheelEvent): void {
    if (!beat) pulse.fill(wheelSpeed());
    pulse[beat++ % 3] = wheelSpeed();
    const speed = pulse[0]! + pulse[1]! + pulse[2]! - Math.max(...pulse) - Math.min(...pulse);
    if (event.deltaY <= 0 || !coasting() || speed > ebb * 1.3 + 0.15) { unwall(); return; }
    ebb = Math.min(ebb, speed);
    const now = event.timeStamp;
    tide.since ||= now;
    tide.sum += event.deltaY;
    if (now - tide.since >= TIDE) {
      const rate = tide.sum / (now - tide.since);
      // Under TRICKLE it is the last of a push, which comes in equal crumbs.
      const kept = tide.before > 0 && rate >= TRICKLE && rate >= tide.last * 0.92 && rate >= tide.before * 0.92;
      tide.before = tide.last;
      tide.last = rate;
      tide.sum = 0;
      tide.since = now;
      if (settled && kept) { unwall(); return; }
    }
    if (event.cancelable) event.preventDefault();
    // In the grid, the last of it gone: the wheel is the page's own again.
    if (settled) { window.clearTimeout(spent); spent = window.setTimeout(unwall, 250); }
  }
  const follow = (to: number, dt: number) => {
    if (!dt) return;
    const omega = 2 / PACE.follow;
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    // No further ahead than the top speed can cover: this is what holds the pace.
    const reach = PACE.follow / PACE.fastest;
    const gap = Math.min(reach, Math.max(-reach, unfold - to));
    const push = (pace + omega * gap) * dt;
    pace = (pace - omega * push) * decay;
    let next = unfold - gap + (gap + push) * decay;
    // Never past where the scroll is.
    if ((to > unfold) === (next > to)) { next = to; pace = 0; }
    if (Math.abs(to - next) < 0.0002 && Math.abs(pace) < 0.002) { next = to; pace = 0; }
    unfold = Math.max(0, next);
  };
  /** A painting's own journey, leaving and landing softly. */
  const soften = (e: number): number => e + PACE.soft * (e * e * (3 - 2 * e) - e);

  const clearTransforms = () => {
    for (const tile of tiles) {
      pictureOf.get(tile)!.style.transform = '';
      tile.style.zIndex = '';
      tile.classList.remove('is-away');
    }
    drawn = [];
    away = [];
    ordered = false;
  };

  /* Each picture is on a layer of its own while it moves, so the move is the compositor's work. */
  const layer = () => {
    window.clearTimeout(unlayer);
    unlayer = 0;
    grid.classList.add('is-layered');
  };
  const releaseLayers = () => {
    window.clearTimeout(unlayer);
    unlayer = window.setTimeout(() => {
      const go = () => { if (settled) grid.classList.remove('is-layered'); };
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 });
      else go();
    }, 700);
  };

  /*
   * SAFARI'S SHARP PILE — Safari draws a painting's layer once, at its size in the grid, and the
   * pile enlarges that drawing, so a painting shown bigger than its tile comes out soft. On a
   * layer of its own (01-grid.css, .is-sharp) the picture is drawn from its file instead, which
   * Safari reads there and then: a few a frame, front of the pile first, only while nothing moves,
   * and only for a painting on the window. In the grid no painting has one.
   */
  const sharp = new Set<HTMLElement>();
  const blunt = (tile: HTMLElement) => {
    if (sharp.delete(tile)) tile.classList.remove('is-sharp');
  };
  const bluntAll = () => { for (const tile of sharp) blunt(tile); };

  /*
   * SAFARI'S FILES AHEAD — a painting that comes back onto the window has its file read again by
   * Safari there and then, on the page's own thread, and a pile gathering from further down the
   * page stalls on a hundred of them. Asked for while the painting is still on its way, the file
   * is read off that thread and is ready; and it comes back on no layer of its own.
   */
  let read: number[] = [];

  const measure = () => {
    if (disabled) return;
    // Taken in the flow: pinned, the grid is off the page.
    unpin();
    clearTransforms();

    live = tiles.filter((tile) => !tile.hidden);
    for (const tile of sharp) if (tile.hidden) blunt(tile);
    pictures = live.map((tile) => pictureOf.get(tile)!);
    imgs = live.map((tile) => tile.querySelector('img'));
    read = [];
    const h = viewH();
    const scroll = window.scrollY;

    // The pile rises into the page on arrival (THE CONTENT RISING, 00-base.css), which moves the
    // grid itself: measured mid-rise, every tile would be taken that far too low.
    const lift = new DOMMatrixReadOnly(getComputedStyle(grid).transform).m42;

    const vw = window.innerWidth;
    const seed = MOTION.seed * 7919;
    const wait = seeded(seed + 17);
    const size = h * (phone.matches ? SCATTER_PHONE.size : SCATTER.size);
    const box = grid.getBoundingClientRect();
    const wall = wallAt(h);
    stage = { top: box.top - lift + scroll, left: box.left, width: box.width, whole: root.scrollHeight, run: wall + h };

    // On a phone every painting of the pile starts wholly on the window (THE PHONE'S EDGES, below).
    const inside = phone.matches;
    targets = live.map((tile, i) => {
      const r = tile.getBoundingClientRect();
      // Paintings from before `since` are not thrown: they wait unseen at the centre.
      // And no more than CAP.thrown of them (SCATTER_PHONE.thrown on a phone), the newest.
      const shown = Number(tile.dataset.year) >= SCATTER.since && tiles.indexOf(tile) < cap.thrown;
      const rand = seeded(seed + i * 101);
      return {
        tx: r.left + r.width / 2,
        ty: r.top - lift + scroll + r.height / 2,
        w: r.width,
        h: r.height,
        s: r.height ? size / r.height : 1,
        ox: shown ? (rand() * 2 - 1) * (inside ? Math.max(0, vw / 2 - (size * r.width) / r.height / 2 - EDGE) : vw * SCATTER.spreadX / 2) : 0,
        oy: shown ? (rand() * 2 - 1) * (inside ? Math.max(0, h / 2 - size / 2 - EDGE) : h * SCATTER.spreadY / 2) : 0,
        shown,
        // The stagger: each waits its share of the unfold before it moves, in a random order.
        delay: MOTION.stagger * wait(),
      };
    });
    measured = targets.length > 0 && targets.every((t) => t.h > 0);
    stale = !measured;
    if (measured && !counted) count(live.filter((_, i) => targets[i]!.shown));
    if (measured && !settled) {
      pin(scroll);
      // The page ends exactly at the wall, whatever else stands in the flow.
      const over = root.scrollHeight - root.clientHeight - wall;
      if (Math.abs(over) >= 1 && stage.run - over > h) {
        stage.run -= over;
        hero.style.height = `${stage.run}px`;
      }
    }
  };

  /* The water: the paintings drift from the pointer (settings: WATER in client/pile.ts). */
  const finger = { x: 0, y: 0, vx: 0, vy: 0, at: 0, on: false };
  const drifts = new Map<HTMLElement, Drift>();
  const driftOf = (tile: HTMLElement): Drift => {
    let d = drifts.get(tile);
    if (!d) { d = { x: 0, y: 0, vx: 0, vy: 0, phase: Math.random() * Math.PI * 2 }; drifts.set(tile, d); }
    return d;
  };
  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || settled || disabled) return;
    const dt = (event.timeStamp - finger.at) / 1000;
    if (finger.on && dt > 0 && dt < 0.2) {
      // Smoothed: single events are jumpy, and a jolt would fling a painting.
      finger.vx += ((event.clientX - finger.x) / dt - finger.vx) * 0.4;
      finger.vy += ((event.clientY - finger.y) / dt - finger.vy) * 0.4;
    }
    finger.x = event.clientX;
    finger.y = event.clientY;
    finger.at = event.timeStamp;
    finger.on = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { finger.on = false; });

  /* A painting clicked while they float opens the gallery, as the arrow does. */
  document.addEventListener('click', (event) => {
    if (settled || disabled || !measured || event.defaultPrevented || event.button !== 0) return;
    if (targetElement(event)?.closest('a, button, input, [role="dialog"]')) return;
    const hit = live.some((tile, i) => {
      if (away[i] || Number(getComputedStyle(tile).opacity) < 0.5) return false;
      const r = pictures[i]!.getBoundingClientRect();
      return event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    });
    if (hit) void pileReady.then(() => glide(gridAt()));
  });

  /* A painting reached with the keys while they float opens the gallery too: pinned, the page cannot scroll to it. */
  grid.addEventListener('focusin', (event) => {
    if (settled || disabled || !measured) return;
    const on = event.target;
    // Not one a click left the focus on, nor the one the address names, which the browser focuses by itself.
    if (!(on instanceof Element) || !on.matches(':focus-visible') || on.matches(':target')) return;
    reached = on;
    void pileReady.then(() => { if (!settled && !disabled) glide(gridAt()); });
  });

  let counted = returning;
  const count = (members: HTMLElement[]) => {
    counted = true;
    const began = performance.now();
    members.forEach((tile, k) => {
      tile.style.setProperty('--count-at', (k / Math.max(1, members.length - 1)).toFixed(4));
      tile.dataset.count = 'wait';
      const enter = () => {
        if (tile.dataset.count !== 'wait') return;
        tile.style.setProperty('--count-late', `${((performance.now() - began) / 1000).toFixed(2)}s`);
        tile.dataset.count = 'in';
      };
      // In once its picture is decoded; one that never arrives is taken off the grid (client/arrive.ts).
      const img = tile.querySelector('img');
      if (!img) enter();
      else void arrived(img).then((ok) => { if (ok) enter(); });
    });
  };
  /** Nothing is left waiting for the count: rule 3, never leave a tile hidden. */
  const endCount = () => {
    for (const tile of tiles) if (tile.dataset.count === 'wait') delete tile.dataset.count;
  };
  // A painting that has come in is done with the count.
  grid.addEventListener('animationend', (event) => {
    if (event.animationName === 'count-in') delete (event.target as HTMLElement).dataset.count;
  });

  const render = (time: number) => {
    frame = 0;
    if (disabled) return;

    // Without a trustworthy measurement there is nothing sensible to draw, so try once more and
    // otherwise sit this frame out — the grid is already in its real positions.
    if (!measured) { measure(); if (!measured) return; }

    // Read once, before anything is written: a read after a write is a style pass of its own.
    const h = viewH();
    const vw = window.innerWidth;
    const scroll = window.scrollY;
    const span = h * SCROLL_SPAN;
    const p = Math.min(1, Math.max(0, scroll / span));
    const before = seen;
    seen = { scroll, at: time };
    if (settled && p >= 1) unseen = false;

    if (lead) lead = scroll > before.scroll || lead > -0.5 ? 0 : lead / 2;

    if (settled) {
      // Still scrolling in the settled grid pushes the release on.
      if (p >= 1) { releaseLayers(); return; }
      // Coming back out of the settled state, at the speed the grid was moving, up to the pace's own.
      settled = false;
      unfold = unseen ? p : 1;
      const since = time - before.at;
      pace = !unseen && since > 0 && since < 100
        ? Math.max(-1 / PACE.fastest, Math.min(0, ((scroll - before.scroll) / since) * 1000 / span))
        : 0;
      pacedAt = 0;
      // From where the page has it, when that is a frame's scroll from the end; a jump starts at the end.
      const near = span - scroll < h * 0.15;
      // Safari has drawn the page about a frame's scroll further on than the script has been told.
      lead = webkit && near && pace < 0 ? Math.max(scroll - before.scroll, -h * 0.15, -scroll) : 0;
      stood = near ? scroll + lead : span;
      // Only when something changed: measuring forces a layout of the whole grid in the very frame
      // the pile starts to move.
      if (stale) measure();
      pin(scroll);
      hide();
      /*
       * Safari, and only Safari, leaves the settled grid painted behind the pile
       * as it gathers again.
       */
      if (webkit) {
        grid.style.visibility = 'hidden';
        void grid.offsetHeight;
        grid.style.visibility = '';
      }
    }

    // Real time, capped so a stalled frame throws nothing.
    const dt = pacedAt ? Math.min(time - pacedAt, 50) / 1000 : 0;
    pacedAt = time;
    // Towards the scroll itself, past the opening's end: the paintings land at their pace, and the
    // grid is handed back on the move.
    const from = unfold;
    follow(Math.max(0, scroll / span), dt);
    // Safari: on the way back to the pile the files are read ahead; standing still, the pile is sharpened.
    const back = webkit && unfold < from;
    const rest = webkit && !pace && unfold === from;
    let room = SHARP.each;

    if (unfold >= 1 && p >= 1) {
      // Settled: back into the flow, where it stands.
      settled = true;
      pacedAt = 0;
      unseen = false;
      if (walled) spent = window.setTimeout(unwall, 250);
      unpin();
      grid.classList.remove('is-stacked');
      clearTransforms();
      bluntAll();
      endCount();
      reveal();
      releaseLayers();
      // A painting the keys reached while they floated is brought onto the window.
      if (reached && reached === document.activeElement) reached.scrollIntoView({ block: 'nearest' });
      reached = null;
      return;
    }
    unseen = false;

    grid.classList.add('is-stacked');
    layer();
    // The scroll the grid stands at, on a whole pixel: the page's own, and on the way back up no
    // lower than the paintings have got to, so the rows wait for them instead of dropping away.
    const at = place(Math.max(scroll + lead, Math.min(unfold * span, stood)));
    moveThumb(scroll);
    // At the page's temporary end: the rest of the flick goes no further (THE WALL).
    if (pinned && scroll >= wallAt(h) - 1) {
      if (!walled) { walled = true; window.addEventListener('wheel', spend, { passive: false }); }
    } else if (walled) unwall();
    const cx = vw * MOTION.cx;
    const cy = at + h * MOTION.cy;
    const travel = 1 - MOTION.stagger;

    // The water's step.
    const water = WATER.on;
    const reach = WATER.reach * h;
    const tether = Math.max(1, WATER.limit * h);
    const slow = Math.exp(-WATER.thick * dt);
    // A cursor that has stopped is still water: its speed dies away.
    const fade = Math.exp(-6 * dt);
    finger.vx *= fade;
    finger.vy *= fade;
    const force = WATER.push * (WATER.still + (1 - WATER.still) * Math.min(1, Math.hypot(finger.vx, finger.vy) / WATER.fast));
    const sway = (time / 1000) * (2 * Math.PI / WATER.sway);

    for (let i = 0; i < live.length; i++) {
      const tile = live[i]!;
      const t = targets[i]!;
      // Each painting's own share of the unfold, after its wait.
      const e = Math.min(1, Math.max(0, (unfold - t.delay) / travel));
      // The order is written once per gathering.
      if (!ordered) tile.style.zIndex = String(live.length - i);
      if (!t.shown) {
        // One the pile does not show is not drawn or moved at all until it is in its place.
        const gone = e < 1;
        if (gone !== (away[i] ?? false)) {
          away[i] = gone;
          tile.classList.toggle('is-away', gone);
        }
        continue;
      }
      const left = 1 - soften(e);
      const s = 1 + (t.s - 1) * left;
      let dx = (cx + t.ox - t.tx) * left;
      let dy = (cy + t.oy - t.ty) * left;
      const off = Math.abs(t.ty + dy - at - h / 2) > h / 2;
      if (back && off) {
        blunt(tile);
        if (e < 1 && time - (read[i] ?? -Infinity) > AHEAD) {
          read[i] = time;
          imgs[i]?.decode().catch(() => undefined);
        }
      } else if (rest && (!off && s > SHARP.over) !== sharp.has(tile)) {
        if (sharp.has(tile)) blunt(tile);
        else if (room-- > 0) { sharp.add(tile); tile.classList.add('is-sharp'); }
      }
      // Only the paintings that are shown float, and less the nearer the grid.
      if (water && e < 1) {
        const d = driftOf(tile);
        const calm = 1 - e;
        if (finger.on && dt) {
          // From the cursor to the nearest point of the painting: nothing when it is over it, so
          // touching is felt the most.
          const X = t.tx + dx + d.x * calm;
          const Y = t.ty + dy + d.y * calm - at;
          const hw = (t.w * s) / 2;
          const hh = (t.h * s) / 2;
          const gap = Math.hypot(
            finger.x - Math.min(X + hw, Math.max(X - hw, finger.x)),
            finger.y - Math.min(Y + hh, Math.max(Y - hh, finger.y)),
          );
          const feel = Math.exp(-((gap / reach) ** 2)) * calm;
          const away = Math.hypot(X - finger.x, Y - finger.y) || 1;
          d.vx += ((finger.vx - d.vx) * WATER.drag + ((X - finger.x) / away) * force) * feel * dt;
          d.vy += ((finger.vy - d.vy) * WATER.drag + ((Y - finger.y) / away) * force) * feel * dt;
        }
        // The window's edge: past it, pressed back in, harder the further out.
        const hx = t.tx + dx;
        const hy = t.ty + dy - at;
        const outX = Math.max(0, hx + d.x - Math.max(vw, hx)) + Math.min(0, hx + d.x - Math.min(0, hx));
        const outY = Math.max(0, hy + d.y - Math.max(h, hy)) + Math.min(0, hy + d.y - Math.min(0, hy));
        d.vx = (d.vx - (d.x * WATER.home + outX * WATER.wall) * dt) * slow;
        d.vy = (d.vy - (d.y * WATER.home + outY * WATER.wall) * dt) * slow;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        // The mooring's length. At its end the painting stops going outward.
        const far = Math.hypot(d.x, d.y);
        if (far > tether) {
          d.x *= tether / far;
          d.y *= tether / far;
          const out = (d.vx * d.x + d.vy * d.y) / tether;
          if (out > 0) { d.vx -= (d.x / tether) * out; d.vy -= (d.y / tether) * out; }
        }
        dx += (d.x + WATER.bob * Math.sin(sway + d.phase)) * calm;
        dy += (d.y + WATER.bob * Math.cos(sway * 0.83 + d.phase * 1.7)) * calm;
      }
      /*
       * THE PHONE'S EDGES — Safari on an iPhone cuts the pinned grid at the window's edges, under
       * the notch, so on a phone a painting never crosses the top or the sides: it bounces off
       * them. Below, the paintings have to leave the window on their way to the grid.
       */
      if (phone.matches && e < 1) {
        const hw = (t.w * s) / 2;
        const hh = (t.h * s) / 2;
        const X = t.tx + dx;
        const Y = t.ty + dy - at;
        const pushX = Math.max(0, EDGE + hw - X) - Math.max(0, X + hw - (vw - EDGE));
        const pushY = Math.max(0, EDGE + hh - Y);
        if (pushX || pushY) {
          dx += pushX;
          dy += pushY;
          const d = drifts.get(tile);
          if (d) {
            if (pushX > 0 && d.vx < 0) d.vx = -d.vx * BOUNCE;
            if (pushX < 0 && d.vx > 0) d.vx = -d.vx * BOUNCE;
            if (pushY > 0 && d.vy < 0) d.vy = -d.vy * BOUNCE;
          }
        }
      }
      // In its place it carries no transform; a value that has not changed is not written again.
      const css = e >= 1 ? '' : `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
      if (css !== (drawn[i] ?? '')) {
        drawn[i] = css;
        pictures[i]!.style.transform = css;
      }
    }
    ordered = true;
    // Water never quite stops, and the pace has its own clock: drawn every frame until the grid has them.
    schedule();
  };

  /** The pile cannot be drawn: stop trying, and leave the grid usable. */
  function giveUp() {
    if (disabled) return;
    disabled = true;
    settled = true;
    unwall();
    unpin();
    clearTransforms();
    endCount();
    grid!.classList.remove('is-stacked', 'is-layered');
    bluntAll();
    window.clearTimeout(watchdog);
    release();
    reveal();
  }

  const schedule = () => { if (!frame && !disabled) frame = requestAnimationFrame(render); };
  const relayout = () => {
    if (disabled) return;
    // Settled, the targets are only marked out of date and re-taken when the pile next gathers —
    // measuring would wipe nothing, but would cost a layout.
    if (settled) { stale = true; return; }
    measure();
    schedule();
  };
  /** Density changes animate the tiles' size, so the layout is not final for half a second. */
  const relayoutAfterResize = () => {
    relayout();
    window.setTimeout(relayout, 560);
  };

  const watchdog = window.setTimeout(() => { if (!measured && !settled) giveUp(); }, WATCHDOG);

  /* The hold (above): the wheel, a finger, the keys and the scrollbar all leave the page at the top. */
  const SCROLL_KEYS = new Set([' ', 'Spacebar', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'End', 'Home']);
  let holding = false;
  const stop = (event: Event) => { if (event.cancelable) event.preventDefault(); };
  const stopKeys = (event: KeyboardEvent) => {
    if (!SCROLL_KEYS.has(event.key)) return;
    if (targetElement(event)?.closest('input, textarea, select, [contenteditable]')) return;
    stop(event);
  };
  const stayTop = () => { if (window.scrollY > 0) window.scrollTo(0, 0); };
  function release(): void {
    if (holding) {
      holding = false;
      root.classList.remove('stack-loading');
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
      window.removeEventListener('keydown', stopKeys);
      window.removeEventListener('scroll', stayTop);
    }
    freed();
  }
  if (returning) {
    reveal();
    release();
  } else {
    holding = true;
    root.classList.add('stack-loading');
    window.addEventListener('wheel', stop, { passive: false });
    window.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('keydown', stopKeys);
    window.addEventListener('scroll', stayTop, { passive: true });
    const all = tiles.flatMap((tile) => tile.querySelector('img') ?? []);
    void Promise.race([
      Promise.all(all.map((img) => arrived(img))),
      new Promise((resolve) => { window.setTimeout(resolve, HOLD_MAX); }),
    ]).then(release);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  /* On a phone the bars coming and going resize the window, but not the opening (viewH): nothing to measure again. */
  let size = `${window.innerWidth}x${viewH()}`;
  window.addEventListener('resize', () => {
    const now = `${window.innerWidth}x${viewH()}`;
    if (phone.matches && now === size) return;
    size = now;
    relayout();
  }, { passive: true });
  // The grid can change shape under the pile (density).
  grid.addEventListener('gridchange', relayoutAfterResize);
  window.addEventListener('load', relayout);
  void document.fonts.ready.then(relayout);

  // A tablet turned upright, or a window drawn in below 900px: the paintings unfold into the
  // phone's two columns instead, measured again.
  phone.addEventListener('change', relayoutAfterResize);

  relayout();
}

/** Show the controls that wait for the pile — the year rail and the density steps. */
let wired = false;
function reveal(): void {
  // Two classes, and the positive one is what the stylesheet reads.
  document.documentElement.classList.remove('stack-running');
  document.documentElement.classList.add('stack-settled');
  // The opening is over, so the browser may have the scroll back: it is what returns the reader to
  // their place when they come back from a painting.
  if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
  // Every time the grid comes to rest, for what reads the element under a still pointer.
  document.dispatchEvent(new CustomEvent('stacksettle'));
  if (wired) return;
  wired = true;
  document.dispatchEvent(new CustomEvent('stackdone'));
}

/** The pile is forming again. */
function hide(): void {
  document.documentElement.classList.add('stack-running');
  document.documentElement.classList.remove('stack-settled');
  document.dispatchEvent(new CustomEvent('stackrestart'));
}
