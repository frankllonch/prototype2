import { reduceMotion, targetElement } from './env.ts';
import { initReel } from './about.ts';

/** The Colour Chart: the opening, the reel, Order yours and the cost stand from the start. */

/** Each column comes in this much later than the one to its left, at most. */
const STAGGER_MS = 260;

/** How far round its loop the reel moves per pixel of scroll. More is faster. */
const REEL_DRIFT = 0.8;
/** How quickly the reel catches up with where the scroll has it. */
const REEL_SETTLE_MS = 70;

export function initChart(): void {
  const chart = document.querySelector<HTMLElement>('[data-chart]');
  if (!chart) return;
  initChartReel(chart);

  /* What is under the cost comes in out of a blur as it reaches the screen. */
  const pops = [...chart.querySelectorAll<HTMLElement>('.chart-in')];
  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    for (const el of pops) el.classList.add('is-in');
    return;
  }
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
  for (const el of pops) seen.observe(el);
}

/**
 * The reel of photographs between the statement and Order yours: About's loop
 * (client/about.ts), seen through the page to the window's edges, in its place
 * from the start and carried round its loop by the window's scroll.
 */
function initChartReel(chart: HTMLElement): void {
  const el = chart.querySelector<HTMLElement>('[data-chart-reel]');
  if (!el) return;
  const panel = document.getElementById('chart-photographs');
  el.addEventListener(
    'click',
    (event) => {
      const item = targetElement(event)?.closest<HTMLElement>('[data-chart-photo]');
      if (item && panel) panel.dataset.figureStart = item.dataset.chartPhoto ?? '0';
    },
    { capture: true },
  );
  const loop = initReel(chart, document.documentElement);
  if (!loop) return;

  // Where the scroll has the reel, eased so its pace never jumps.
  let at = window.scrollY;
  let frame = 0;
  let last = 0;
  const place = () => loop.scrolled(0, reduceMotion.matches ? 0 : at * REEL_DRIFT);
  const tick = (now: number) => {
    frame = 0;
    const to = window.scrollY;
    at += (to - at) * (1 - Math.exp(-Math.min(64, now - last) / REEL_SETTLE_MS));
    last = now;
    if (Math.abs(to - at) < 0.1) at = to;
    place();
    if (at !== to) frame = requestAnimationFrame(tick);
  };
  const schedule = () => {
    if (frame || reduceMotion.matches) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const measure = () => { if (loop.measure()) place(); };
  measure();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(measure));
  void document.fonts?.ready.then(measure);
  for (const img of el.querySelectorAll<HTMLImageElement>('img')) {
    if (!img.complete) img.addEventListener('load', measure, { once: true });
  }
}
