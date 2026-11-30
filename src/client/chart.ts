import { targetElement } from './env.ts';
import { initReel } from './about.ts';

/** The Colour Chart: the page stands as it is; only the reel of photographs is wired up. */
export function initChart(): void {
  const chart = document.querySelector<HTMLElement>('[data-chart]');
  if (chart) initChartReel(chart);
}

/**
 * The reel of photographs between the statement and Order yours: About's loop
 * (client/about.ts), seen through the page to the window's edges, stepped by its
 * chevrons.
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
  const still = () => { if (loop.measure()) loop.scrolled(0, 0); };
  window.addEventListener('resize', () => requestAnimationFrame(still));
  void document.fonts?.ready.then(still);
  for (const img of el.querySelectorAll<HTMLImageElement>('img')) {
    if (!img.complete) img.addEventListener('load', still, { once: true });
  }
  still();
}
