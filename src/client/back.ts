import { cssMs } from './env.ts';

/*
 * BACK TO A PAGE — from a painting to the gallery, by Close or the browser's
 * back. When the browser fetches the gallery again rather than keeping it, it
 * would be drawn bare and then fill in picture by picture, which reads as the
 * whole page loading anew. Instead it waits under the paper (`arrive-back`, set
 * in the head by components/layout.ts) until the pictures on the window are
 * in, and then comes out from under it in one dissolve (`back-reveal`,
 * 00-base.css), where it was left, with the bar's colour it had.
 */

/* THE WAIT — the longest the page is held for its pictures, in ms; it comes out then whatever is in. */
const HOLD = 1000;

/** Whether the picture is in and decoded, or has failed: either way it is not waited for any longer. */
function ready(img: HTMLImageElement): Promise<void> {
  const decode = () => img.decode().catch(() => undefined);
  if (img.complete) return decode();
  return new Promise<void>((resolve) => {
    const done = () => { void decode().then(resolve); };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', () => resolve(), { once: true });
  });
}

let unmark = 0;
/** Out from under the paper, in one dissolve. */
export function uncover(): void {
  const root = document.documentElement;
  root.classList.remove('arrive-back');
  root.classList.add('back-reveal');
  window.clearTimeout(unmark);
  const ms = cssMs(getComputedStyle(root), '--back-reveal') || 700;
  unmark = window.setTimeout(() => root.classList.remove('back-reveal'), ms + 100);
}

export function initBack(): void {
  const root = document.documentElement;
  if (!root.classList.contains('arrive-back')) return;

  // The browser puts the page back where it was by itself; where it has not yet, it goes there now.
  const y = (history.state as { cvY?: unknown } | null)?.cvY;
  if (typeof y === 'number' && Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);

  // The pictures on the window, and a little past it either way.
  const h = window.innerHeight;
  const near = [...document.querySelectorAll<HTMLImageElement>('main img, .grid img')].filter((img) => {
    const box = img.getBoundingClientRect();
    return box.width > 0 && box.bottom > -h * 0.25 && box.top < h * 1.25;
  });
  let done = false;
  const out = () => {
    if (done) return;
    done = true;
    // Two frames, so what has just been decoded is on the screen before the paper lifts.
    requestAnimationFrame(() => requestAnimationFrame(uncover));
  };
  void Promise.all(near.map(ready)).then(out);
  window.setTimeout(out, HOLD);
}
