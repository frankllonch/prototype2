/** Media queries every module consults. Evaluated once, shared everywhere. */
export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
export const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
/** The phone layout: everything below 900px wide. */
export const phone = window.matchMedia('(max-width: 899px)');
/**
 * The window's height as the Artwork opening reads it. On a phone the browser's own bars grow and
 * shrink as the page scrolls, and with them the window: the opening is measured against the
 * height with the bars shown, which holds still, so the pile does not jump when they move.
 */
export const viewH = (): number => (phone.matches ? document.documentElement.clientHeight : window.innerHeight);
/** The gallery's opening is running: the paintings cannot be pointed at, and nothing else under the pointer scrolls. */
export const piling = (): boolean => document.documentElement.classList.contains('stack-running');

/** The letters of a word as a reader counts them; by code point where Intl.Segmenter is missing. */
export function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter !== 'function') return Array.from(text);
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment);
}

/** A custom property holding a CSS time, in milliseconds. */
export function cssMs(style: CSSStyleDeclaration, name: string): number {
  const v = style.getPropertyValue(name).trim();
  return (Number.parseFloat(v) || 0) * (v.endsWith('ms') ? 1 : 1000);
}

/** The element an event happened on: null for the window or document, the parent for a text node. */
export function targetElement(event: Event): Element | null {
  const target = event.target;
  if (target instanceof Element) return target;
  return target instanceof Node ? target.parentElement : null;
}

/** True for a plain left click — modified clicks mean "open this elsewhere". */
export const isPlainClick = (event: MouseEvent): boolean =>
  !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0;

/**
 * Gives focus from a script (back to the photograph a viewer was opened from, or to Close as a
 * panel opens) without the element answering as if it were hovered.
 */
export function returnFocus(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.dataset.quietFocus = '';
  el.focus({ preventScroll: true });
  const done = () => { delete el.dataset.quietFocus; };
  // Focus may not take — the element hidden, or gone — and a mark left behind would quiet the
  // next, real, keyboard focus.
  if (document.activeElement === el) el.addEventListener('blur', done, { once: true });
  else done();
}
