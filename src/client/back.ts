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

/*
 * THE LAST PAINTING — walking on from painting to painting, the gallery is still the one step
 * back. Back to it, it stands at the painting last looked at rather than at the one the walk
 * started from. A painting's page notes itself (`notePainting`, client/paging.ts); the gallery
 * reads the note once.
 */
const LAST = 'cv-last-painting';

/** On a painting's page: this is the one last looked at, from that gallery. */
export function notePainting(gallery: string): void {
  try { sessionStorage.setItem(LAST, JSON.stringify({ gallery, painting: location.pathname })); } catch { /* private mode */ }
}

/** Where the gallery should stand to show the painting last looked at, or null where it is already in view. */
export function lastPaintingAt(): number | null {
  let note: { gallery?: string; painting?: string } | null = null;
  try {
    note = JSON.parse(sessionStorage.getItem(LAST) ?? 'null');
    sessionStorage.removeItem(LAST);
  } catch { return null; }
  if (!note?.painting || note.gallery !== location.pathname) return null;
  const tile = [...document.querySelectorAll<HTMLAnchorElement>('a.tile')]
    .find((a) => new URL(a.href, location.href).pathname === note!.painting);
  if (!tile) return null;
  // Where it is drawn: the gallery places its paintings itself (client/stack.ts).
  const box = tile.getBoundingClientRect();
  const h = window.innerHeight;
  // Already wholly on the window where the page was left: it stays there.
  if (box.top >= 0 && box.bottom <= h) return null;
  return Math.max(0, Math.round(window.scrollY + box.top - (h - box.height) / 2));
}

/** The page goes to `y`, and stays there through the browser's own putting back of the scroll at load. */
export function standAt(y: number): void {
  window.scrollTo(0, y);
  try { history.replaceState({ ...(history.state ?? {}), cvY: y }, ''); } catch { /* no matter */ }
  if (document.readyState === 'complete') return;
  window.addEventListener('load', () => requestAnimationFrame(() => {
    if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
  }), { once: true });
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
  const last = lastPaintingAt();
  if (last !== null) standAt(last);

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
