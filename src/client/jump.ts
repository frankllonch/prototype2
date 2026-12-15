import { isPlainClick, reduceMotion } from './env.ts';
import { glide } from './glide.ts';
import { nextHue } from './hues.ts';

/*
 * THE KINDS AT THE TOP of Exhibitions and Commissioned, as filters (Frank, 15 Dec): a kind
 * pressed keeps its own group and folds the others away; pressed again, the others unfold
 * back. Nothing snaps: the groups going close up, the ones coming open out and rise, with no
 * fade (Frank, 15 Dec: sliding only), and the chosen one travels up into the room they leave. The address stays as it is,
 * so the browser's Back still leaves the page in one step.
 */

/* THE MOTION — how long a group takes to fold or unfold, and on what curve. */
const FOLD_MS = 700;
const EASE = 'cubic-bezier(0.45, 0, 0.25, 1)';

const BOX = ['height', 'marginTop', 'marginBottom', 'paddingTop', 'paddingBottom'] as const;

/** The group's box as it stands, to fold from or unfold to. */
function box(el: HTMLElement): Keyframe {
  const style = getComputedStyle(el);
  const frame: Keyframe = { transform: 'none' };
  for (const key of BOX) frame[key] = style[key];
  return frame;
}
const flat: Keyframe = { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', transform: 'translateY(-12px)' };

const running = new WeakMap<HTMLElement, Animation>();

function fold(el: HTMLElement): void {
  if (el.hidden) return;
  running.get(el)?.cancel();
  if (reduceMotion.matches) { el.hidden = true; return; }
  el.style.overflow = 'clip';
  const motion = el.animate([box(el), flat], { duration: FOLD_MS, easing: EASE });
  running.set(el, motion);
  motion.onfinish = () => { el.hidden = true; el.style.overflow = ''; running.delete(el); };
}

function unfold(el: HTMLElement): void {
  const wasHidden = el.hidden;
  running.get(el)?.cancel();
  el.hidden = false;
  el.style.overflow = '';
  // Shown at once rather than when it is reached (client/blocks.ts).
  el.classList.add('is-in');
  if (!wasHidden || reduceMotion.matches) return;
  el.style.overflow = 'clip';
  const motion = el.animate([{ ...flat, transform: 'translateY(16px)' }, box(el)], { duration: FOLD_MS, easing: EASE });
  running.set(el, motion);
  motion.onfinish = () => { el.style.overflow = ''; running.delete(el); };
}

export function initJump(): void {
  for (const nav of document.querySelectorAll<HTMLElement>('.exh-jump')) {
    const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[data-jump]')];
    const groupOf = (link: HTMLAnchorElement) =>
      document.getElementById(decodeURIComponent(new URL(link.href).hash.slice(1)));
    const groups = links.map(groupOf).filter((g): g is HTMLElement => g !== null);
    let chosen: HTMLElement | null = null;
    let lastPress = -Infinity;

    for (const link of links) {
      link.addEventListener('click', (event) => {
        if (!isPlainClick(event)) return;
        const group = groupOf(link);
        if (!group) return;
        event.preventDefault();
        // One tap, one change: a second click a moment after the first (a phone can send one with
        // a tap) would put back at once what the first took away.
        const now = performance.now();
        if (now - lastPress < 450) return;
        lastPress = now;
        chosen = chosen === group ? null : group;
        // A finger never hovers, so the kind chosen draws its colour here, as a hover would.
        if (chosen && (event as PointerEvent).pointerType !== 'mouse') {
          const n = nextHue();
          if (n >= 0) link.style.setProperty('--exh-hover', `var(--hue-${n})`);
        }
        for (const other of links) {
          if (other === link && chosen) other.setAttribute('aria-current', 'true');
          else other.removeAttribute('aria-current');
        }
        nav.classList.toggle('is-filtered', chosen !== null);
        // On a phone the groups stand apart by a margin above each; the one left alone loses its own
        // (01-grid.css), gliding up rather than jumping.
        const list = group.parentElement;
        const before = groups.map((g) => getComputedStyle(g).marginTop);
        list?.classList.toggle('is-filtered', chosen !== null);
        groups.forEach((g, i) => {
          const after = getComputedStyle(g).marginTop;
          if (!g.hidden && after !== before[i] && !reduceMotion.matches) {
            g.animate([{ marginTop: before[i] }, { marginTop: after }], { duration: FOLD_MS, easing: EASE });
          }
        });
        for (const g of groups) {
          if (!chosen || g === chosen) unfold(g);
          else fold(g);
        }
        // Read far down the list, the page goes back up to where the kinds are.
        const top = nav.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.25;
        if (window.scrollY > Math.max(0, top)) glide(Math.max(0, top));
      });
    }
  }
}
