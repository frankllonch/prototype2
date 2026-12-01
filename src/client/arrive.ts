/** A painting's picture, fetched and decoded before it is shown, and fetched again if it fails. */

/* THE RETRIES — how long to wait before each new attempt, in ms. After the last, the painting is taken off the grid. */
const RETRIES = [400, 1200, 3000];
/** How long one attempt may take before it is counted as failed. */
const ATTEMPT_MAX = 15000;
/** How long the decode may hold a painting that has its bytes. */
const DECODE_MAX = 400;

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

/** Whether the picture has arrived; `fresh` waits for the next load or error, as a new address still reports the old attempt. */
function settle(img: HTMLImageElement, fresh: boolean): Promise<boolean> {
  if (!fresh && img.complete) return Promise.resolve(img.naturalWidth > 0);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      img.removeEventListener('load', onLoad);
      img.removeEventListener('error', onError);
      window.clearTimeout(timer);
      resolve(ok);
    };
    const onLoad = () => done(img.naturalWidth > 0);
    const onError = () => done(false);
    img.addEventListener('load', onLoad);
    img.addEventListener('error', onError);
    // Only a new attempt is timed: a first one may be a lazy picture still waiting to be scrolled to.
    const timer = fresh ? window.setTimeout(() => done(img.complete && img.naturalWidth > 0), ATTEMPT_MAX) : 0;
  });
}

/* Each address with a mark of the attempt, so neither the browser nor a cache hands back the failure. */
const marked = (url: string, attempt: number) => {
  const clean = url.replace(/[?&]retry=\d+$/, '');
  return `${clean}${clean.includes('?') ? '&' : '?'}retry=${attempt}`;
};
const markedSet = (srcset: string, attempt: number) => srcset.split(',').map((part) => {
  const [url, ...rest] = part.trim().split(/\s+/);
  return url ? [marked(url, attempt), ...rest].join(' ') : '';
}).filter(Boolean).join(', ');

/** Asks for the picture again: every source of its <picture>, since any of them may be the one chosen. */
function refetch(img: HTMLImageElement, attempt: number): void {
  // Now, wherever it is on the page: it is already late.
  img.loading = 'eager';
  const picture = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null;
  if (picture) {
    for (const source of picture.querySelectorAll('source')) {
      if (source.srcset) source.srcset = markedSet(source.srcset, attempt);
    }
  }
  if (img.srcset) img.srcset = markedSet(img.srcset, attempt);
  const src = img.getAttribute('src');
  if (src) img.src = marked(src, attempt);
}

const arrivals = new WeakMap<HTMLImageElement, Promise<boolean>>();

/** Resolves once the picture is in and decoded (true), or has failed every attempt (false). */
export function arrived(img: HTMLImageElement): Promise<boolean> {
  const known = arrivals.get(img);
  if (known) return known;
  const arrival = (async () => {
    for (let attempt = 0; ; attempt++) {
      if (await settle(img, attempt > 0)) {
        await Promise.race([img.decode().catch(() => undefined), wait(DECODE_MAX)]);
        return true;
      }
      const delay = RETRIES[attempt];
      if (delay === undefined) return false;
      await wait(delay);
      refetch(img, attempt + 1);
    }
  })();
  arrivals.set(img, arrival);
  return arrival;
}

/** A painting that could not be fetched at all leaves the grid rather than staying as an empty box. */
function drop(img: HTMLImageElement): void {
  const tile = img.closest<HTMLElement>('.tile');
  if (!tile || tile.hidden) return;
  tile.hidden = true;
  tile.closest('[data-grid]')?.dispatchEvent(new Event('gridchange'));
}

/** Every painting on a grid is watched, and fetched again if it fails. */
export function initArrive(): void {
  for (const img of document.querySelectorAll<HTMLImageElement>('.tile img')) {
    void arrived(img).then((ok) => { if (!ok) drop(img); });
  }
}
