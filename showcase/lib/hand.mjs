/**
 * The hand that moves the ball. Real mouse events through Playwright, so every effect
 * on the site answers exactly as it does for a visitor: the ball, its wobble, the sweep,
 * the names over paintings, the tilt.
 */

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Hand {
  constructor(page, { pace = 1 } = {}) {
    this.page = page;
    this.pace = pace;
    this.x = 0;
    this.y = 0;
  }

  /** Waits `ms`, stretched by the pace (a slower pace for a calmer film). */
  wait(ms) { return sleep(ms * this.pace); }

  /** Puts the pointer somewhere without travelling. */
  async place(x, y) {
    this.x = x; this.y = y;
    await this.page.mouse.move(x, y);
  }

  /**
   * Travels to (x, y) along a gentle curve, easing in and out, the way a hand
   * moves a mouse: it bows a little to one side and settles on the target.
   */
  async glide(x, y, { ms, bow = 0.12 } = {}) {
    const fromX = this.x, fromY = this.y;
    const dist = Math.hypot(x - fromX, y - fromY);
    if (dist < 1) return;
    const time = (ms ?? Math.min(1300, 380 + dist * 0.75)) * this.pace;
    // The curve's control point, off to one side of the straight line.
    const side = (Math.random() < 0.5 ? -1 : 1) * bow * dist;
    const cx = (fromX + x) / 2 + (-(y - fromY) / dist) * side;
    const cy = (fromY + y) / 2 + ((x - fromX) / dist) * side;
    const start = Date.now();
    for (;;) {
      const t = Math.min(1, (Date.now() - start) / time);
      const e = easeInOut(t);
      const px = (1 - e) ** 2 * fromX + 2 * (1 - e) * e * cx + e * e * x;
      const py = (1 - e) ** 2 * fromY + 2 * (1 - e) * e * cy + e * e * y;
      this.x = px; this.y = py;
      await this.page.mouse.move(px, py);
      if (t >= 1) break;
      await sleep(14);
    }
  }

  /** Where an element is, or null when it is not on the page or has no size. */
  async box(target) {
    const loc = typeof target === 'string' ? this.page.locator(target).first() : target;
    try {
      await loc.waitFor({ state: 'attached', timeout: 4000 });
      const b = await loc.boundingBox();
      return b && b.width > 0 && b.height > 0 ? b : null;
    } catch { return null; }
  }

  /** Travels to an element (its middle, or a point given as fractions of its box). */
  async to(target, { at = [0.5, 0.5], ms, bow } = {}) {
    const b = await this.box(target);
    if (!b) { console.warn('  (not found)', typeof target === 'string' ? target : 'locator'); return false; }
    await this.glide(b.x + b.width * at[0], b.y + b.height * at[1], { ms, bow });
    return true;
  }

  /** A click where the ball is: pressed a beat, so the wobble shows. */
  async click({ hold = 110 } = {}) {
    await this.page.mouse.down();
    await sleep(hold);
    await this.page.mouse.up();
  }

  /** Travel, settle, click. */
  async press(target, opts = {}) {
    if (!(await this.to(target, opts))) return false;
    await this.wait(opts.settle ?? 380);
    await this.click();
    return true;
  }

  /**
   * Scrolls with the wheel, in small notches like a trackpad, over `ms`.
   * Eased, so it starts and ends softly.
   */
  async scroll(dy, { ms = 1400, dx = 0 } = {}) {
    const time = ms * this.pace;
    const start = Date.now();
    let done = 0, doneX = 0;
    for (;;) {
      const t = Math.min(1, (Date.now() - start) / time);
      const e = easeInOut(t);
      const step = Math.round(dy * e - done), stepX = Math.round(dx * e - doneX);
      if (step || stepX) { await this.page.mouse.wheel(stepX, step); done += step; doneX += stepX; }
      if (t >= 1) break;
      await sleep(16);
    }
  }

  /** Wanders over a box, for things that answer to the pointer moving (tilt). */
  async wander(target, { loops = 1, ms = 2400 } = {}) {
    const b = await this.box(target);
    if (!b) return;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    const rx = b.width * 0.36, ry = b.height * 0.36;
    const time = ms * this.pace;
    const start = Date.now();
    for (;;) {
      const t = Math.min(1, (Date.now() - start) / time);
      const a = t * Math.PI * 2 * loops - Math.PI / 2;
      // A figure of eight.
      const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a * 2) * ry * 0.8;
      if (t === 0 || Math.hypot(px - this.x, py - this.y) > 260) await this.glide(px, py, { ms: 500 });
      else { this.x = px; this.y = py; await this.page.mouse.move(px, py); }
      if (t >= 1) break;
      await sleep(16);
    }
  }
}
