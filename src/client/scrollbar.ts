/** A handle on the page rather than a scrollbar beside it. */
let thumb: HTMLElement | null = null;
/** The page's whole height while the gallery's opening holds it shorter (client/stack.ts); 0 when it does not. */
let held = 0;
let length = 0;
let view = 0;
/** What the held handle was last given. */
let put = '';

const size = () => {
  if (!thumb) return;
  const whole = held || document.documentElement.scrollHeight;
  view = window.innerHeight;
  // Nothing to report on a page that fits.
  length = whole <= view + 1 ? 0 : Math.max(36, Math.round((view / whole) * view));
  thumb.style.setProperty('--thumb-h', `${length}px`);
};

/** The handle stands for the whole page, not the held one: sized against `whole`, and put at `scroll` by the script. */
export function holdThumb(whole: number, scroll: number): void {
  held = whole;
  if (!thumb) return;
  thumb.classList.add('is-held');
  size();
  moveThumb(scroll);
}
export function moveThumb(scroll: number): void {
  if (!thumb || !held) return;
  const run = Math.max(1, held - view);
  const at = `translateY(${(Math.min(1, Math.max(0, scroll / run)) * (view - length)).toFixed(1)}px)`;
  if (at !== put) thumb.style.transform = put = at;
}
/** Back to the page's own scroll; the page is its whole height again, so the size stands. */
export function freeThumb(): void {
  held = 0;
  if (!thumb) return;
  thumb.classList.remove('is-held');
  thumb.style.transform = put = '';
}

export function initScrollbar(): void {
  thumb = document.createElement('div');
  thumb.className = 'scroll-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  if (held) thumb.classList.add('is-held');
  document.body.append(thumb);

  size();
  if (held) moveThumb(window.scrollY);
  window.addEventListener('resize', size);
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(document.documentElement);
}
