import { reduceMotion } from './env.ts';

/** Every group of Exhibitions and Commissioned after the first, each one sliding up whole (01-grid.css). */
const BLOCKS = '.xlist > .xgroup:not(:first-of-type)';

let seen: IntersectionObserver | undefined;

const blocks = () => [...document.querySelectorAll<HTMLElement>(BLOCKS)];

/** From the first scroll down, not on arriving: a group already peeking in waits for it too. */
function arm(): void {
  const scrolls = document.documentElement.scrollHeight > window.innerHeight + 1;
  if (!scrolls) {
    for (const el of blocks()) el.classList.add('is-in');
    return;
  }
  const start = () => {
    if (window.scrollY <= 0) return;
    window.removeEventListener('scroll', start);
    for (const el of blocks()) if (!el.classList.contains('is-in')) seen?.observe(el);
  };
  window.addEventListener('scroll', start, { passive: true });
  start();
}

export function initBlocks(): void {
  if (!blocks().length) return;
  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    for (const el of blocks()) el.classList.add('is-in');
    return;
  }
  seen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        seen?.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  arm();
}

/** Back at the top with the content rising again: the groups below wait for the first scroll once more. */
export function hideBlocks(): void {
  if (!seen) return;
  seen.disconnect();
  for (const el of blocks()) el.classList.remove('is-in');
  arm();
}
