import { phone, reduceMotion } from './env.ts';

/** Matches About's own: a beat later from one column to the next. */
const STAGGER_MS = 260;

/** What's Color? */
const BLOCKS = [
  // What's Color?'s names
  '.wc-page .wc-numeral', '.wc-page .wc-names',
  // an edition's own page
  '.wc-edition > .wc-numeral', '.wc-edition > .wc-names', '.wc-book', '.wc-say',
  '.wc-cell-name', '.wc-cell-meta', '.wc-cell-text > *', '.wc-back', '.wc-foot',
].join(', ');

/** The note's height, for the gap the names stop at under it (04-whats-color.css). */
function measureNote(): void {
  const page = document.querySelector<HTMLElement>('.wc-page');
  const block = page?.querySelector<HTMLElement>('.wc-note .wc-lead-block');
  if (!page || !block) return;
  const set = () => page.style.setProperty('--wc-note-h', `${block.offsetHeight}px`);
  new ResizeObserver(set).observe(block);
  set();
}

export function initReveal(): void {
  measureNote();
  if (!phone.matches || reduceMotion.matches || !('IntersectionObserver' in window)) return;
  const blocks = [...document.querySelectorAll<HTMLElement>(BLOCKS)];
  if (!blocks.length) return;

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
    { rootMargin: '0px 0px -8% 0px' },
  );
  for (const el of blocks) {
    el.classList.add('phone-pop');
    seen.observe(el);
  }
}
