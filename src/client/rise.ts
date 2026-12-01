import { reduceMotion } from './env.ts';
import { hideBlocks } from './blocks.ts';

/** The content rising, again (THE CONTENT RISING in 00-base.css). */
export const RISING = '.xlist, .wc-page, .chart';

export function replayRise(): void {
  if (reduceMotion.matches) return;
  hideBlocks();
  for (const el of document.querySelectorAll<HTMLElement>(RISING)) {
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = 'content-rise var(--rise-time) var(--rise-ease) var(--rise-delay) backwards';
  }
}

/** Whether this page has anything that rises. */
export const rises = (): boolean => document.querySelector(RISING) !== null;
