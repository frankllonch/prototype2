/**
 * The sheet under the scroll: the wheel glides, and the masthead leaves more slowly than the text,
 * growing smaller as it goes, so the text overtakes it and is cut off cleanly beneath it. Nothing
 * is revealed; everything is on the sheet from the start. A computer only, and only while the
 * photograph is there: with the text given the whole sheet (the round button) it is as it was.
 */
import { phone, reduceMotion } from './env.ts';

interface Pace { readonly speed: number; readonly size: number }
/** How much of the text's pace each piece keeps, and the size it comes down to. */
const TITLE: Pace = { speed: 0.6, size: 0.78 };
const META: Pace = { speed: 0.75, size: 0.9 };
/** The scroll over which the masthead comes down to that size, px. */
const SHRINK_OVER = 300;
/** What is left of the distance to go after a frame at 60 a second: the wheel's glide. */
const GLIDE = 0.5;
/** Clear paper between the masthead and where the text is cut, px. */
const CUT_GAP = 10;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function initSheetMotion(): void {
  for (const sheet of document.querySelectorAll<HTMLElement>('[data-sheet]')) {
    const panel = sheet.closest<HTMLElement>('[data-panel]');
    const text = sheet.querySelector<HTMLElement>('[data-sheet-text]');
    const prose = sheet.querySelector<HTMLElement>('.sheet-prose');
    if (!panel || !text || !prose) continue;

    const piece = (pace: Pace) => (el: HTMLElement): [HTMLElement, Pace] => [el, pace];
    const pieces = [
      ...[...sheet.querySelectorAll<HTMLElement>('.sheet-title')].map(piece(TITLE)),
      ...[...sheet.querySelectorAll<HTMLElement>('.sheet-lines, .sheet-when')].map(piece(META)),
    ];

    const on = () => !phone.matches && !reduceMotion.matches && !sheet.classList.contains('is-wide-text');
    const max = () => Math.max(0, text.scrollHeight - text.clientHeight);

    let cur = 0, target = 0, gliding = false;
    let then = 0, running = false, placed = false;

    /* The wheel, ahead of sheets.ts, which otherwise moves the text by the wheel's own jumps. */
    panel.addEventListener('wheel', (event) => {
      // Being taken back to its top before the round button's move (sheet-morph.ts).
      if (sheet.hasAttribute('data-homing')) { event.preventDefault(); event.stopPropagation(); return; }
      if (!on()) return;
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      event.stopPropagation();
      const unit = event.deltaMode === 1 ? parseFloat(getComputedStyle(text).lineHeight) || 40
        : event.deltaMode === 2 ? text.clientHeight : 1;
      target = clamp((gliding ? target : text.scrollTop) + event.deltaY * unit, 0, max());
      cur = text.scrollTop;
      gliding = true;
    }, { passive: false, capture: true });

    const clear = () => {
      for (const [el] of pieces) { el.style.translate = ''; el.style.scale = ''; el.style.transformOrigin = ''; }
      prose.style.maskImage = '';
      prose.style.removeProperty('-webkit-mask-image');
      placed = false;
    };

    const frame = (now: number) => {
      if (!panel.classList.contains('is-open')) { running = false; gliding = false; clear(); return; }
      requestAnimationFrame(frame);
      const frames = clamp((now - then) / 16.667, 0.25, 4);
      then = now;
      if (!on()) { gliding = false; if (placed) clear(); return; }

      if (sheet.hasAttribute('data-homing')) gliding = false;
      if (gliding) {
        cur += (target - cur) * (1 - Math.pow(GLIDE, frames));
        if (Math.abs(target - cur) < 0.4) { cur = target; gliding = false; }
        text.scrollTop = cur;
      }
      const y = text.scrollTop;

      for (const [el, { speed, size }] of pieces) {
        const scale = 1 + (size - 1) * clamp(y / SHRINK_OVER, 0, 1);
        el.style.translate = y > 0.05 ? `0 ${(y * (1 - speed)).toFixed(2)}px` : '';
        el.style.scale = y > 0.05 ? scale.toFixed(4) : '';
        el.style.transformOrigin = 'left top';
      }
      /* The text is cut where it reaches whatever of the masthead it is overtaking. */
      let mask = '';
      if (y > 1 && pieces.length) {
        const cut = Math.max(...pieces.map(([el]) => el.getBoundingClientRect().bottom)) - prose.getBoundingClientRect().top + CUT_GAP;
        if (cut > 0) mask = `linear-gradient(to bottom, transparent ${cut.toFixed(1)}px, #000 ${cut.toFixed(1)}px)`;
      }
      prose.style.maskImage = mask;
      prose.style.setProperty('-webkit-mask-image', mask);
      placed = true;
    };

    const start = () => {
      gliding = false;
      if (running) return;
      running = true;
      then = performance.now();
      requestAnimationFrame(frame);
    };
    panel.addEventListener('panelopen', start);
    if (panel.classList.contains('is-open')) start();
  }
}
