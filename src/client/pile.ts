/**
 * THE OPENING'S SHAPE — where each painting starts before the scroll lays it
 * into the grid, and how it travels there (client/stack.ts runs it).
 */

/* The paintings thrown across the window: how far, in windows; their height, in window heights (repeated in the theme's cv_pile_sizes()); the first year shown. */
export const SCATTER = { spreadX: 1.2, spreadY: 0.95, size: 0.24, since: 2021 };
/*
 * THE PHONE (under 900px wide, as the page is first opened). The window is tall and narrow: a
 * painting a quarter of its height would be half its width, so the pile is drawn smaller there.
 * And it holds a fifth of the paintings a computer's does (Frank, 14 Dec: the full pile lagged,
 * then half of it still did; 36 too few, 15 back). size: 0.17 until 14 Dec evening, then 20% bigger (Frank):
 * `most` in the opening at all, `thrown` of those across the window, as CAP below.
 */
export const SCATTER_PHONE = { size: 0.2, most: 51, thrown: 39 };

/*
 * THE CAP — how many paintings, the newest first, the opening holds: fetched before the scroll is
 * let go, and unfolded by it. Those are also as many as it held before 2026-12-07's additions (185,
 * of which 125 were thrown). `most`: in the opening at all; `thrown`: of those, at most so many
 * across the window (the rest wait unseen, as before `since`). Every older painting is simply in
 * the grid below, fetched as the reader nears it.
 */
export const CAP = { most: 185, thrown: 125 };

/* The travel: the scroll it takes, in screen heights; each painting's wait, as a share of it; the centre on the window. */
export const MOTION = { span: 1.45, stagger: 0.26, cx: 0.5, cy: 0.5, seed: 38 };

/*
 * THE PACE — the paintings follow the scroll, they are not thrown by it.
 * fastest: the least time the whole unfold takes, in seconds, however hard the page is scrolled.
 * follow: how softly they trail a scroll slower than that, in seconds.
 * soft: how gently each painting leaves and lands, 0 (even speed) to 1 (stopped at both ends).
 * slack: how far past the opening's end the page scrolls before the paintings are in, in screen heights.
 */
export const PACE = { fastest: 1.2, follow: 0.12, soft: 0.7, slack: 0.16 };

/*
 * THE WATER — how the paintings float while they wait at the top of the gallery,
 * before the scroll takes them to the grid.
 */
export const WATER = {
  on: true,
  reach: 0.16,
  drag: 2.2,
  push: 700,
  still: 0.2,
  fast: 900,
  thick: 3,
  home: 1,
  limit: 0.2,
  wall: 60,
  bob: 5,
  sway: 7,
};

/** How much scrolling, in screen heights, the opening takes. */
export const scrollSpan = (): number => MOTION.span;

/** A small seeded generator, so the opening looks the same every time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
