/**
 * The film (pages/film.html): the effects of the site, each big in the frame, one flowing into
 * the next, the ball leading. The ball is the site's own, moved by the real mouse; window.film
 * (pages/film.js) sets each stage. Timings in ms at pace 1. It ends where it begins, on the
 * empty first card with the ball in the same place, so the video loops.
 *
 *  Claudia Valsells → sweep → Nova web → click
 *  the paintings of 2025 and 2026 pop in one by one over the whole frame and float; the ball
 *  pushes through them → the scroll deals them into the grid (100) → 50, 25, 100, Equal, To scale
 *  → the tilt → the menu, big, every name a new colour → Exhibitions: the bar, the list slides up
 *  → Color Chart: the photographs go round with the scroll → About: written on the click, the
 *  photographs, the record blurring in, with Quins Webs as an art fair → click
 *  → Link a la bio → sweep → Esperem que us agradi → click → back to the empty first card
 */

const W = (page) => page.viewportSize().width;
const H = (page) => page.viewportSize().height;
const f = (page, js, arg) => page.evaluate(js, arg);
/** Where the ball starts, and ends. */
const HOME = (page) => [W(page) * 0.8, H(page) * 0.7];

/**
 * Starts a stretch driven by the scroll, scrolls it, and waits for it to finish. Scroll a third
 * more than the span: at a device scale above 1 the page hears the wheel that much smaller.
 */
async function scrolled(page, hand, armJs, span, dy, ms) {
  await f(page, armJs, span);
  await hand.scroll(dy, { ms });
  await f(page, () => window.film.done());
}

export const SCENES = [
  {
    name: 'intro',
    start: '/__showcase/film.html',
    // Before the camera rolls: everything loaded, the ball in its place.
    async prepare({ page, hand }) {
      await page.waitForFunction(() => window.film);
      await f(page, () => window.film.ready);
      await hand.place(...HOME(page));
      await page.waitForTimeout(500);
    },
    async play({ page, hand, wait }) {
      await wait(250);
      await f(page, () => window.film.intro.type('Claudia Valsells'));
      await hand.to('[data-sc="intro"] .fx-sweep', { at: [0.62, 0.55], ms: 650 });
      await wait(380);
      await f(page, () => window.film.intro.swap('Nova web'));
      await wait(300);
      await hand.click({ hold: 120 });
      // The word goes and the paintings start coming at once.
      await f(page, () => { window.film.go('art', { mode: 'fade' }); });
    },
  },

  {
    name: 'paintings',
    async play({ page, hand, wait }) {
      // They pop in one by one over the whole frame and float; the ball goes through them
      // and they drift from it, as on the site.
      const arriving = f(page, () => window.film.arrive(1500));
      await hand.glide(W(page) * 0.28, H(page) * 0.4, { ms: 750, bow: 0.25 });
      await hand.glide(W(page) * 0.7, H(page) * 0.58, { ms: 700, bow: 0.22 });
      await arriving;
      // The scroll deals them into the grid, at 100.
      await scrolled(page, hand, (span) => window.film.armDeal(span), 1000, 1400, 1050);
    },
  },

  {
    name: 'density',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.controls(true));
      await wait(120);
      for (const sel of ['[data-cols="4"]', '[data-cols="3"]', '[data-cols="6"]', '[data-scale="off"]', '[data-scale="on"]']) {
        await hand.press(`.fx-controls ${sel}`, { settle: 60, ms: 300, bow: 0.05 });
        await wait(430);
      }
    },
  },

  {
    name: 'tilt',
    async play({ page, hand, wait }) {
      // The painting under the ball comes forward and leans towards it.
      const at = await f(page, () => window.film.at(1));
      await hand.glide(at.x, at.y, { ms: 380 });
      await f(page, () => window.film.focus());
      await hand.wander('.fx-p.is-lead', { loops: 1, ms: 1500 });
      // Out of the ball: the next scene.
      await hand.glide(W(page) * 0.3, H(page) * 0.32, { ms: 320 });
      await f(page, () => window.film.go('menu'));
    },
  },

  {
    name: 'menu',
    async play({ page, hand, wait }) {
      // Down the menu: every name a new colour.
      const rows = page.locator('.fx-menu .fx-rows .fx-sweep');
      for (let i = 0; i < 6; i++) {
        await hand.to(rows.nth(i), { at: [0.3 + (i % 2) * 0.35, 0.55], ms: i ? 270 : 380, bow: 0.06 });
        await wait(150);
      }
      // Exhibitions: the menu folds into the bar and the list slides up.
      await hand.to(rows.nth(1), { at: [0.5, 0.5], ms: 420 });
      await wait(150);
      await hand.click();
      await wait(650);
      // Up through the rows to the bar, each row its own colour.
      for (const n of [6, 3]) {
        await hand.to(page.locator('.fx-xrow').nth(n), { at: [0.45, 0.5], ms: 320, bow: 0.05 });
        await wait(160);
      }
    },
  },

  {
    name: 'chart',
    async play({ page, hand, wait }) {
      await hand.press('.fx-bar a[data-k="color-chart"]', { settle: 80, ms: 420 });
      await wait(250);
      // The photographs go round with the scroll, a little way.
      await hand.to('.fx-chart .fx-reel', { at: [0.6, 0.5], ms: 420 });
      await scrolled(page, hand, (span) => window.film.armChart(span), 700, 1000, 1300);
    },
  },

  {
    name: 'about',
    async play({ page, hand, wait }) {
      // Written as soon as it is clicked.
      await hand.press('.fx-bar a[data-k="about"]', { settle: 80, ms: 420 });
      await hand.glide(W(page) * 0.88, H(page) * 0.62, { ms: 900, bow: 0.1 });
      await f(page, () => window.film.typed());
      await wait(150);
      // The photographs, then the record blurring in.
      await scrolled(page, hand, (span) => window.film.armAbout(span), 1100, 1500, 1700);
      // The studio, as an art fair: its colour, then the click, and the page goes with it.
      await hand.to('.fx-go[data-quins]', { at: [0.4, 0.3], ms: 520 });
      await wait(400);
      await hand.click({ hold: 120 });
      await f(page, () => window.film.left());
    },
  },

  {
    name: 'outro',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.outro.type('Link a la bio'));
      await hand.to('[data-sc="outro"] .fx-sweep', { at: [0.5, 0.55], ms: 560 });
      await wait(340);
      await f(page, () => window.film.outro.swap('Esperem que us agradi'));
      await wait(320);
      await hand.click({ hold: 140 });
      // Back to the first card, empty; the ball goes home: the film starts again from here.
      await f(page, () => window.film.looped());
      await hand.glide(...HOME(page), { ms: 850 });
      await wait(250);
    },
  },
];
