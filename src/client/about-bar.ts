/*
 * About is a section like the others (Claudia, 14 Dec): while it is up, the bar
 * stands clear above it with ABOUT as the page you are on, and there is no Close —
 * the bar is the way on, and Back or Escape put it away (client/panels.ts). The
 * bar's lift is in 02-overlays.css; here the block in the bar moves to ABOUT and back.
 */
export function initAboutBar(): void {
  const about = document.getElementById('about');
  const link = document.querySelector<HTMLElement>('.top a[data-panel-open="about"]');
  if (!about || !link) return;
  // The page under About: its name has the block until About comes up.
  const page = document.querySelector<HTMLElement>('.top [aria-current="page"]:not([data-panel-open="about"])');
  const sync = () => {
    const up = about.classList.contains('is-open');
    if (up === (link.getAttribute('aria-current') === 'page')) return;
    if (up) {
      page?.removeAttribute('aria-current');
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
      page?.setAttribute('aria-current', 'page');
    }
  };
  new MutationObserver(sync).observe(about, { attributes: true, attributeFilter: ['class'] });
  sync();
}
