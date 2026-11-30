import { reduceMotion, targetElement } from './env.ts';
import { initReel, type Loop } from './about.ts';

/** The Colour Chart's opening. */

/** Each column comes in this much later than the one to its left, at most. */
const STAGGER_MS = 260;

/** The photographs. */
const REEL_LEAD = 0.1;
const REEL_HOLD = 0.6;
const REEL_DRIFT = 0.8;
/** How far into its way in the chevron carries the reel. More is further. */
const REEL_CUE = 0.45;
/** How quickly the reel catches up with where the scroll has it. */
const REEL_SETTLE_MS = 70;
/** And how gently it comes in for a reader already past it as it starts. */
const REEL_ARRIVE_MS = 320;

export function initChart(): void {
  const chart = document.querySelector<HTMLElement>('[data-chart]');
  if (!chart) return;
  const opening = chart.querySelector<HTMLElement>('[data-chart-opening]');
  const stage = chart.querySelector<HTMLElement>('[data-chart-stage]');
  const pops = [...chart.querySelectorAll<HTMLElement>('.chart-in')];

  const reel = initChartReel(chart);
  const hold = chart.querySelector<HTMLElement>('[data-chart-hold]');
  const held = chart.querySelector<HTMLElement>('[data-chart-held]');

  if (reduceMotion.matches || !opening || !stage || !('IntersectionObserver' in window)) {
    for (const el of pops) el.classList.add('is-in');
    reel?.still();
    return;
  }

  /* -------------------------------------------------------- the fade-ins */

  const seen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        const across = entry.boundingClientRect.left / Math.max(1, window.innerWidth);
        el.style.setProperty('--pop-delay', `${Math.round(Math.max(0, across) * STAGGER_MS)}ms`);
        el.classList.add('is-in');
        seen.unobserve(el);
      }
    },
    { rootMargin: '0px 0px -2% 0px' },
  );
  let watching = false;
  const watch = (landed = false) => {
    if (watching) return;
    watching = true;
    for (const el of pops) seen.observe(el);
    reel?.go(() => reelRun, landed);
    if (landed) return settle();
    lastY = window.scrollY;
    window.addEventListener('scroll', onReturn, { passive: true });
    onReturn();
  };

  /* --------------------------------------------------------------- the run */

  const holdRun = document.createElement('div');
  holdRun.setAttribute('aria-hidden', 'true');
  if (reel && hold) {
    hold.append(holdRun);
    hold.classList.add('is-held');
  }

  // The opening's place on the page, read off the box that is never held.
  let top = 0;
  // The scroll the reel comes in over.
  let reelRun = { from: 0, to: 1 };
  let settled = false;
  const measure = () => {
    if (settled) return;
    top = hold ? hold.getBoundingClientRect().top + window.scrollY : opening.offsetTop;
    if (!reel || !held) return;
    // Held with the photographs a gap above the foot of the screen, or at the top if they are
    // already higher than that.
    const h = window.innerHeight;
    const gap = Number.parseFloat(getComputedStyle(chart.querySelector('[data-chart-reel]')!).marginTop) || 0;
    const at = Math.min(0, h - held.offsetHeight - gap);
    holdRun.style.height = `${Math.round(h * REEL_HOLD)}px`;
    hold?.style.setProperty('--hold-top', `${at}px`);
    reelRun = { from: top - h * REEL_LEAD, to: top - at + h * REEL_HOLD };
    chart.dataset.chartReel = String(reelRun.from + (reelRun.to - reelRun.from) * REEL_CUE);
  };
  measure();
  window.addEventListener('resize', measure);
  void document.fonts?.ready.then(measure);

  /* ------------------------------------------------------- once, and done */

  // Everything comes in once, on the way down, and then stays as it is: when the runs are spent,
  // or the reader turns back, they are taken out of the page, with the scroll moved by as much, so
  // nothing on screen moves and nothing is held again on the way up.
  let lastY = 0;
  let idle = 0;
  const settle = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(idle);
    window.removeEventListener('scroll', onReturn);
    const was = stage.getBoundingClientRect().top;
    // Read first: a page made shorter may clamp it.
    const y = window.scrollY;
    const root = document.documentElement;
    root.style.overflowAnchor = 'none';
    holdRun.remove();
    hold?.classList.remove('is-held');
    delete chart.dataset.chartReel;
    window.scrollTo({ top: window.scrollY + stage.getBoundingClientRect().top - was, behavior: 'instant' });
    reel?.settled(y - window.scrollY);
    requestAnimationFrame(() => root.style.removeProperty('overflow-anchor'));
  };
  const onReturn = () => {
    const y = window.scrollY;
    if (y < lastY - 2) return settle();
    lastY = y;
    window.clearTimeout(idle);
    if (y >= (reel ? reelRun.to : top)) idle = window.setTimeout(settle, 200);
  };

  // A reload or a back-navigation that lands down the page: it stands in place.
  watch(window.scrollY > window.innerHeight * 0.1);
}

/** The scroll the reel comes in over, in pixels of the page. */
interface ReelRun { from: number; to: number }

/**
 * The reel of photographs between the statement and Order yours: About's loop
 * (client/about.ts), seen through the page to the window's edges, and moved by
 * the window's scroll instead of About's panel's.
 */
function initChartReel(chart: HTMLElement): { still(): void; go(run: () => ReelRun, landed: boolean): void; settled(removed: number): void } | null {
  const el = chart.querySelector<HTMLElement>('[data-chart-reel]');
  if (!el) return null;
  const panel = document.getElementById('chart-photographs');
  el.addEventListener(
    'click',
    (event) => {
      const item = targetElement(event)?.closest<HTMLElement>('[data-chart-photo]');
      if (item && panel) panel.dataset.figureStart = item.dataset.chartPhoto ?? '0';
    },
    { capture: true },
  );
  const loop: Loop | null = initReel(chart, document.documentElement);
  if (!loop) return null;
  // Off to the side they would only be asked for as they slide in.
  for (const img of el.querySelectorAll<HTMLImageElement>('img')) img.loading = 'eager';

  let started = false;
  let reelRun = (): ReelRun => ({ from: 0, to: 1 });
  let start = 0;
  // Where the reader's scroll has the reel, eased twice over, so neither its place nor its pace
  // ever jumps.
  let eased = 0;
  let at = 0;
  // Once it has come in, it stays in, and moves round its loop one way as the page goes down and
  // the other as it comes up: `zero` is the scroll at which it stands in its place, `rest` what is
  // left of its way in, `shift` the scroll taken out of the page with the runs.
  let inPlace = false;
  let landed = false;
  let zero = 0;
  let rest = 0;
  let shift = 0;
  let settle = REEL_SETTLE_MS;
  let frame = 0;
  let last = 0;

  const entryAt = (p: number, drift: number) => start - (2 * start - drift) * p + (start - drift) * p * p;
  const place = () => {
    if (inPlace) return loop.scrolled(rest, (at - zero) * REEL_DRIFT);
    const { from, to } = reelRun();
    const run = Math.max(1, to - from);
    const past = at - from;
    if (past >= run) return loop.scrolled(0, (past - run) * REEL_DRIFT);
    // In over the run, slowing to exactly the pace it then drifts at.
    const p = Math.max(0, past / run);
    const drift = Math.min(start, run * REEL_DRIFT);
    loop.scrolled(entryAt(p, drift), 0);
  };

  const tick = (now: number) => {
    frame = 0;
    const dt = Math.min(64, now - last);
    last = now;
    const to = window.scrollY + shift;
    settle += (REEL_SETTLE_MS - settle) * (1 - Math.exp(-dt / REEL_ARRIVE_MS));
    const k = 1 - Math.exp(-dt / settle);
    eased += (to - eased) * k;
    at += (eased - at) * k;
    if (Math.abs(to - eased) < 0.1 && Math.abs(to - at) < 0.1) eased = at = to;
    if (rest) {
      // Turned back before it was in: it finishes coming in first.
      rest *= Math.exp(-dt / REEL_ARRIVE_MS);
      if (rest < 0.5) rest = 0;
      zero = at;
    }
    place();
    if (at !== to || rest) frame = requestAnimationFrame(tick);
  };
  const schedule = () => {
    if (!started || frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const measure = () => {
    if (!loop.measure()) return;
    start = loop.start;
    if (!started) return loop.scrolled(start, 0);
    place();
  };
  measure();
  window.addEventListener('resize', () => requestAnimationFrame(measure));
  void document.fonts?.ready.then(measure);
  for (const img of el.querySelectorAll<HTMLImageElement>('img')) {
    if (!img.complete) img.addEventListener('load', measure, { once: true });
  }

  return {
    still() {
      const still = () => { if (loop.measure()) loop.scrolled(0, 0); };
      window.addEventListener('resize', () => requestAnimationFrame(still));
      still();
    },
    go(run, arrived) {
      if (started) return;
      started = true;
      reelRun = run;
      landed = arrived;
      // Arriving down the page (a reload, Back): it stands in its place.
      eased = at = landed ? reelRun().to : Math.min(window.scrollY, reelRun().from);
      if (!landed) settle = REEL_ARRIVE_MS;
      place();
      window.addEventListener('scroll', schedule, { passive: true });
      schedule();
    },
    settled(removed) {
      const { from, to } = reelRun();
      const run = Math.max(1, to - from);
      shift = removed;
      if (landed) eased = at = window.scrollY + shift;
      zero = landed ? at : Math.min(at, to);
      rest = landed || at >= to ? 0 : entryAt(Math.max(0, (at - from) / run), Math.min(start, run * REEL_DRIFT));
      inPlace = true;
      place();
      schedule();
    },
  };
}
