import { viewH } from './env.ts';
import { glide, topOf } from './glide.ts';
import { SCROLL_SPAN, gridAt, pileReady } from './stack.ts';

export function initScrollCue(): void {
  const cue = document.querySelector<HTMLElement>('[data-scroll-cue]');
  if (!cue) return;

  const root = document.documentElement;
  let gone = false;

  let threshold = () => window.innerHeight * 0.1;

  // The Colour Chart: the cue asks until the foot of the page, and carries the photographs in.
  const chart = document.querySelector<HTMLElement>('[data-chart]');
  if (chart) {
    threshold = () => Math.max(
      document.documentElement.scrollHeight - window.innerHeight - 2,
      window.innerHeight * 0.1,
    );
  }
  // What's Color?: the end of the note's hold, where the names have come up under it.
  const note = document.querySelector<HTMLElement>('.wc-page .wc-note');

  /*
   * The gallery's opening is one long "keep going" too: the cue asks until the
   * scroll has laid every painting into the grid, and asks again whenever the
   * reader comes back up and they gather (below).
   */
  if (document.querySelector('[data-stack]')) {
    threshold = () => (document.querySelector('[data-hero]')
      ? viewH() * SCROLL_SPAN - 2
      : window.innerHeight * 0.1);
  }

  const update = () => {
    if (gone) return;
    if (window.scrollY < threshold()) return;
    gone = true;
    root.classList.add('is-scrolled');
    window.removeEventListener('scroll', update);
  };

  update();
  window.addEventListener('scroll', update, { passive: true });

  /*
   * Clicked, the cue goes where it points: on to the next part of the page, by
   * the site's own glide.
   */
  // Not while the gallery's opening holds the scroll for its paintings: it goes once they are in.
  cue.addEventListener('click', () => { void pileReady.then(go); });
  const go = () => {
    const y = window.scrollY;
    const h = window.innerHeight;
    const stops: number[] = [];
    if (document.querySelector('[data-hero]')) stops.push(gridAt());
    if (note) stops.push(topOf(note) + note.offsetHeight - h);
    const next = stops.find((at) => at > y + h * 0.05);
    if (next !== undefined) glide(next);
    else glide(y + h * 0.9);
  };

  /* The gallery's paintings gathering again (client/stack.ts). */
  const again = () => {
    if (!gone) return;
    gone = false;
    root.classList.remove('is-scrolled');
    window.addEventListener('scroll', update, { passive: true });
  };
  document.addEventListener('stackrestart', again);
}
