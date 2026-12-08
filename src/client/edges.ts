import { phone } from './env.ts';

/*
 * UNDER THE BARS — Safari on an iPhone draws the page itself under the status bar and under its
 * floating toolbar, and cuts whatever is `position: fixed` at their edges: a cover that fills the
 * window stopped there, and the page showed sharp past it. Each cover is carried on past both edges
 * by two strips laid in the page (00-base.css, `.edge`), which take its ground, its blur and its
 * opacity as they stand.
 */

/* THE REACH — how far past the window's edges a cover is carried, in px. */
const REACH = 320;
/* How long the strips keep following once nothing is seen to move, in ms. */
const LINGER = 300;

/** The covers: what fills the window over the page. The bar is one only as the phone's menu screen. */
const COVERS = '.panel-veil, .panel, .about, .inq, .wc-book-view, .lightbox-veil, .top';
const touch = window.matchMedia('(hover: none) and (pointer: coarse)');

interface Strips { readonly over: HTMLElement; readonly under: HTMLElement; shown: boolean; look: string }

/** The cover as it is drawn now: its place among the layers, its ground and how much of it shows; null when none of it does. */
function drawn(cover: HTMLElement): { z: string; ground: string; blur: string; opacity: number } | null {
  if (cover.classList.contains('top') && !phone.matches) return null;
  const style = getComputedStyle(cover);
  if (style.position !== 'fixed' || style.visibility !== 'visible' || style.display === 'none') return null;
  let opacity = Number(style.opacity);
  let z = style.zIndex;
  // Inside another layer, it is that layer's place and that layer's fade too.
  for (let up = cover.parentElement; up && up !== document.body; up = up.parentElement) {
    const outer = getComputedStyle(up);
    if (outer.display === 'none' || outer.visibility !== 'visible') return null;
    opacity *= Number(outer.opacity);
    if (outer.zIndex !== 'auto') z = outer.zIndex;
  }
  if (!(opacity > 0.002)) return null;
  const blur = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter') || 'none';
  const ground = style.backgroundColor;
  if (blur === 'none' && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(ground)) return null;
  return { z, ground, blur, opacity };
}

export function initEdges(): void {
  if (!touch.matches) return;
  const covers = [...document.querySelectorAll<HTMLElement>(COVERS)];
  if (!covers.length) return;

  const holder = document.createElement('div');
  holder.className = 'edges';
  holder.setAttribute('aria-hidden', 'true');
  holder.style.setProperty('--edge-reach', `${REACH}px`);
  // The window as a fixed layer has it, which is where Safari cuts.
  const probe = document.createElement('div');
  probe.className = 'edges-probe';
  document.body.append(holder, probe);

  const strips = new Map<HTMLElement, Strips>();
  const stripsOf = (cover: HTMLElement): Strips => {
    let pair = strips.get(cover);
    if (!pair) {
      const make = () => { const el = document.createElement('div'); el.className = 'edge'; el.hidden = true; return el; };
      pair = { over: make(), under: make(), shown: false, look: '' };
      strips.set(cover, pair);
      // In the covers' own order, so that two on one level lie as they do.
      const later = covers.slice(covers.indexOf(cover) + 1).map((c) => strips.get(c)).find(Boolean);
      if (later) later.over.before(pair.over, pair.under); else holder.append(pair.over, pair.under);
    }
    return pair;
  };

  let anyShown = false;
  let put = '';
  /** Where the strips lie: against the window's two edges, in the page. */
  const place = () => {
    if (!anyShown) return;
    const box = probe.getBoundingClientRect();
    const y = window.scrollY;
    const at = `${(y + box.top - REACH).toFixed(2)}px|${(y + box.bottom).toFixed(2)}px`;
    if (at === put) return;
    put = at;
    const [over, under] = at.split('|');
    holder.style.setProperty('--edge-over', over!);
    holder.style.setProperty('--edge-under', under!);
  };

  /** What the strips show; true while a cover is on its way in or out. */
  const paint = (): boolean => {
    let moving = false;
    anyShown = false;
    for (const cover of covers) {
      const now = drawn(cover);
      if (!now) {
        const pair = strips.get(cover);
        if (pair?.shown) { pair.over.hidden = pair.under.hidden = true; pair.shown = false; pair.look = ''; }
        continue;
      }
      anyShown = true;
      if (!moving && (cover.getAnimations?.().length ?? 0) > 0) moving = true;
      const pair = stripsOf(cover);
      const look = `z-index:${now.z};background-color:${now.ground};-webkit-backdrop-filter:${now.blur};backdrop-filter:${now.blur};opacity:${now.opacity}`;
      if (look !== pair.look) { pair.over.style.cssText = pair.under.style.cssText = pair.look = look; }
      if (!pair.shown) { pair.over.hidden = pair.under.hidden = false; pair.shown = true; }
    }
    return moving;
  };

  let frame = 0;
  let until = 0;
  const step = () => {
    frame = 0;
    if (paint()) until = performance.now() + LINGER;
    place();
    if (performance.now() < until) frame = requestAnimationFrame(step);
  };
  /** Something may have changed: followed frame by frame until it has come to rest. */
  const follow = () => {
    until = performance.now() + LINGER;
    if (!frame) frame = requestAnimationFrame(step);
  };

  const watch = new MutationObserver(follow);
  const watched = new Set<Element>([document.documentElement, document.body, ...covers]);
  for (const cover of covers) for (let up = cover.parentElement; up && up !== document.body; up = up.parentElement) watched.add(up);
  // The page's own style is written on every scroll by other modules, and says nothing of a cover.
  for (const el of watched) {
    const own = el === document.documentElement || el === document.body;
    watch.observe(el, { attributes: true, attributeFilter: own ? ['class'] : ['class', 'hidden', 'style'] });
  }
  for (const type of ['transitionrun', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationcancel']) {
    document.addEventListener(type, (event) => { if (watched.has(event.target as Element)) follow(); }, true);
  }
  // The page moving under a cover, the toolbar drawing in, the phone turned.
  window.addEventListener('scroll', () => { if (anyShown) place(); }, { passive: true });
  window.addEventListener('resize', follow);
  window.visualViewport?.addEventListener('resize', follow);
  window.addEventListener('pageshow', follow);
  phone.addEventListener('change', follow);
  follow();
}
