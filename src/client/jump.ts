import { isPlainClick } from './env.ts';
import { glide } from './glide.ts';

/**
 * Exhibitions' kinds at the top of the list: each glides down to its group, which
 * comes to stand under the bar (its `scroll-margin-top`, 01-grid.css). The
 * address is left as it is, so the browser's Back still leaves the page in one step.
 */
export function initJump(): void {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-jump]')) {
    link.addEventListener('click', (event) => {
      if (!isPlainClick(event)) return;
      const group = document.getElementById(decodeURIComponent(new URL(link.href).hash.slice(1)));
      if (!group) return;
      event.preventDefault();
      // Shown at once rather than when it is reached (client/blocks.ts): it is where the page is going.
      group.classList.add('is-in');
      // Read from the layout, not from a group still rising into place.
      let top = 0;
      for (let node: HTMLElement | null = group; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
      const margin = parseFloat(getComputedStyle(group).scrollMarginTop) || 0;
      glide(Math.max(0, top - margin));
    });
  }
}
