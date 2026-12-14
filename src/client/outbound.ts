/*
 * Links that leave the site — a shop, a studio, a magazine — open in a tab of their own, so the
 * site stays where it was behind them (Claudia, 14 Dec: buying the scarf, the only way back was
 * the browser's Back).
 */
export function initOutbound(): void {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')) {
    if (link.target || new URL(link.href, location.href).origin === location.origin) continue;
    link.target = '_blank';
    const rel = new Set(link.rel.split(/\s+/).filter(Boolean));
    rel.add('noopener');
    link.rel = [...rel].join(' ');
  }
}
