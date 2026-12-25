import { cssMs } from './env.ts';

/*
 * BACK TO A PAGE — from a painting to the gallery, by Close or the browser's
 * back. When the browser fetches the gallery again rather than keeping it, it
 * would play its entrance again. Marked `arrive-back` (set in the head by
 * components/layout.ts) it skips that and stands where it was left, with the
 * bar's colour it had. It no longer waits under the paper for its pictures
 * (Frank, 14 Dec: that read as a blank flash).
 */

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

/*
 * FROM THE PAPER — a painting's Close fades its page to the paper before it steps back, so the
 * gallery comes in from the paper too. The browser's own back covers nothing first, and there the
 * gallery is simply there: paper put over it then would be a blank flash (Frank, 14 Dec). The note
 * is read here, or in the head (components/layout.ts) where the page is fetched again.
 */
const PAPER = 'cv-from-paper';

/** On a painting's page, as it steps back: the paper is all the way up. */
export function notePaper(): void {
  try { sessionStorage.setItem(PAPER, String(Date.now())); } catch { /* private mode: it is simply there */ }
}

/** On the page come back to: whether it comes in from the paper. */
export function fromPaper(): boolean {
  try {
    const at = Number(sessionStorage.getItem(PAPER));
    sessionStorage.removeItem(PAPER);
    return Date.now() - at < 5000;
  } catch { return false; }
}

/*
 * NOTHING HOVERED ON THE WAY BACK — the gallery is kept with the painting just clicked still
 * hovered, and comes back under a pointer that was on its way to Close. Neither is a hand on a
 * painting: every one stays sharp until the mouse moves, the page is scrolled or Tab is pressed.
 */
export function restHover(): void {
  document.documentElement.classList.add('hover-rest');
}

function wakeHover(): void {
  const root = document.documentElement;
  let at: { x: number; y: number } | null = null;
  const wake = () => { at = null; root.classList.remove('hover-rest'); };
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !root.classList.contains('hover-rest')) return;
    // A browser can send a move for a pointer that has not moved, when the page under it changes.
    if (at && (at.x !== event.clientX || at.y !== event.clientY)) wake();
    else at = { x: event.clientX, y: event.clientY };
  }, { passive: true });
  window.addEventListener('wheel', wake, { passive: true });
  document.addEventListener('keydown', (event) => { if (event.key === 'Tab') wake(); });
  window.addEventListener('pagehide', restHover);
}

let unmark = 0;
/** The page is shown: in one dissolve where it comes from the paper, else at once. */
export function uncover(): void {
  const root = document.documentElement;
  root.classList.remove('arrive-back');
  // `back-stands` stays on: without it the bar's block would drop in a second time once this is over.
  // Revealed for good, so that the paper's own entrance never plays once this is lifted.
  root.classList.add('back-reveal', 'back-stands', 'is-revealed');
  window.clearTimeout(unmark);
  const ms = cssMs(getComputedStyle(root), '--back-reveal') || 700;
  unmark = window.setTimeout(() => root.classList.remove('back-reveal', 'from-paper'), ms + 100);
}

export function initBack(): void {
  const root = document.documentElement;
  wakeHover();
  if (!root.classList.contains('arrive-back')) return;
  restHover();

  // The browser puts the page back where it was by itself; where it has not yet, it goes there now.
  const y = (history.state as { cvY?: unknown } | null)?.cvY;
  if (typeof y === 'number' && Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
  const last = lastPaintingAt();
  if (last !== null) standAt(last);

  // Not held for them any more (Frank, 14 Dec: the wait under the paper read as a blank flash):
  // the page is there at once, and the pictures already in the browser's cache come with it.
  requestAnimationFrame(uncover);
}
