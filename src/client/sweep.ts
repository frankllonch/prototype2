import { cssMs, isPlainClick, phone, reduceMotion, targetElement } from './env.ts';
import { nextHue } from './hues.ts';

/**
 * The bar's sweep: each hover draws its block a new colour from the What's Color list; the page
 * you are on keeps its own block and only changes that block's colour while hovered.
 */
export function initSweep(): void {
  for (const word of document.querySelectorAll<HTMLElement>('.top [data-roll]')) {
    // On the opening page the block only comes out once the film has passed (00-base.css).
    const here = () => word.getAttribute('aria-current') === 'page'
      && !document.querySelector('.has-film:not(.is-film-past)');
    let tinted = false;
    const enter = () => {
      const n = nextHue();
      if (n < 0) return;
      tinted = here();
      word.style.setProperty(tinted ? '--bar-swatch' : '--fx-paint', `var(--neg-${n})`);
    };
    const leave = () => { if (tinted) word.style.removeProperty('--bar-swatch'); tinted = false; };
    word.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') enter(); });
    word.addEventListener('focus', () => { if (word.matches(':focus-visible')) enter(); });
    word.addEventListener('pointerleave', leave);
    word.addEventListener('blur', leave);
  }
}

/**
 * The phone's menu screen has no pointer to hover with, so the sweep plays on the tap itself: the
 * word takes its block, the tap waits `--tap-sweep-hold` (09-phone.css), and only then goes on
 * to wherever it was going (client/menu.ts, transitions.ts, panels.ts hear it as before).
 */
export function initTapSweep(): void {
  const root = document.documentElement;
  if (root.dataset.hover !== 'sweep') return;
  let passing = false;
  let busy = false;
  const showing = () => (root.classList.contains('is-menu-open') || root.classList.contains('is-start'))
    && !root.classList.contains('is-menu-collapsed') && !root.classList.contains('is-menu-closing');

  document.addEventListener('click', (event) => {
    if (passing || !phone.matches || !isPlainClick(event) || reduceMotion.matches) return;
    const word = targetElement(event)?.closest<HTMLAnchorElement>('.top a[href][data-roll]');
    if (!word) return;
    // A second tap while the first is sweeping changes nothing.
    if (busy) { event.preventDefault(); event.stopPropagation(); return; }
    if (!showing()) return;
    const n = nextHue();
    if (n < 0) return;
    event.preventDefault();
    event.stopPropagation();
    busy = true;
    unsweep();
    word.style.setProperty('--tap-paint', `var(--hue-${n})`);
    word.classList.add('is-swept');
    window.setTimeout(() => {
      busy = false;
      passing = true;
      try { word.click(); } finally { passing = false; }
    }, cssMs(getComputedStyle(root), '--tap-sweep-hold'));
  }, true);

  // The block goes with the menu: the next time the menu shows, no word wears one.
  const unsweep = () => {
    for (const el of document.querySelectorAll<HTMLElement>('.top .is-swept')) {
      el.classList.remove('is-swept');
      el.style.removeProperty('--tap-paint');
    }
  };
  new MutationObserver(() => { if (!showing() && !root.classList.contains('is-menu-closing')) unsweep(); })
    .observe(root, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('pageshow', (event) => { if (event.persisted) unsweep(); });
}
