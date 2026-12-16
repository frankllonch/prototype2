/**
 * The film (pages/film.html): the effects of the site, each big in the frame, one flowing into
 * the next, the ball leading. The ball is the site's own, moved by the real mouse; window.film
 * (pages/film.js) sets each stage. Timings in ms at pace 1. It ends where it begins, on the
 * empty first card with the ball in the same place, so the video loops.
 *
 *  Claudia Valsells → sweep → Nova web → click
 *  the paintings arrive one by one, spread over the frame → the scroll deals them into the grid (100)
 *  the pointer is the caption, the ball back between paintings → 50, 25, 100, Equal, To scale
 *  the tilt → the menu, big, every name a new colour → Exhibitions: the bar, the list slides up
 *  → Color Chart: the photographs go round with the scroll → About: typed by the scroll, the
 *  photographs, the record blurring in, with Quins Webs as an art fair → click
 *  → Link a la bio → sweep → Esperem que us agradi → click → back to the empty first card
 */

const W = (page) => page.viewportSize().width;
const H = (page) => page.viewportSize().height;
const f = (page, js, arg) => page.evaluate(js, arg);
/** Where the ball starts, and ends. */
const HOME = (page) => [W(page) * 0.8, H(page) * 0.7];

/** Starts a stretch driven by the scroll, scrolls it, and waits for it to finish. */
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
      await wait(300);
      await f(page, () => window.film.intro.type('Claudia Valsells'));
      await hand.to('[data-sc="intro"] .fx-sweep', { at: [0.62, 0.55], ms: 750 });
      await wait(420);
      await f(page, () => window.film.intro.swap('Nova web'));
      await wait(350);
      await hand.click({ hold: 140 });
      await f(page, () => window.film.go('art'));
    },
  },

  {
    name: 'paintings',
    async play({ page, hand, wait }) {
      // One by one, all over the frame.
      const arriving = f(page, () => window.film.arrive());
      await hand.glide(W(page) * 0.62, H(page) * 0.5, { ms: 1100 });
      await arriving;
      await wait(200);
      // The scroll deals them into the grid, at 100.
      await scrolled(page, hand, (span) => window.film.armDeal(span), 1100, 1400, 1500);
    },
  },

  {
    name: 'caption',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.captions(true));
      // Over each painting the ball becomes its name; between two, the ball is back.
      const route = [7, [7, 8], 8, [8, 14], 14, [14, 13], 13];
      for (const step of route) {
        const at = Array.isArray(step)
          ? await f(page, ([a, b]) => window.film.gap(a, b), step)
          : await f(page, (k) => window.film.at(k), step);
        await hand.glide(at.x, at.y, { ms: Array.isArray(step) ? 260 : 300, bow: 0.04 });
        await wait(Array.isArray(step) ? 260 : 420);
      }
      await f(page, () => window.film.captions(false));
    },
  },

  {
    name: 'density',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.controls(true));
      await wait(200);
      for (const sel of ['[data-cols="4"]', '[data-cols="3"]', '[data-cols="6"]', '[data-scale="off"]', '[data-scale="on"]']) {
        await hand.press(`.fx-controls ${sel}`, { settle: 140, ms: 420, bow: 0.05 });
        await wait(720);
      }
    },
  },

  {
    name: 'tilt',
    async play({ page, hand, wait }) {
      // The painting under the ball comes forward and leans towards it.
      const at = await f(page, () => window.film.at(1));
      await hand.glide(at.x, at.y, { ms: 500 });
      await f(page, () => window.film.focus());
      await hand.wander('.fx-p.is-lead', { loops: 1, ms: 2000 });
      // Out of the ball: the next scene.
      await hand.glide(W(page) * 0.3, H(page) * 0.32, { ms: 420 });
      await f(page, () => window.film.go('menu'));
    },
  },

  {
    name: 'menu',
    async play({ page, hand, wait }) {
      // Down the menu: every name a new colour.
      const rows = page.locator('.fx-menu .fx-rows .fx-sweep');
      for (let i = 0; i < 6; i++) {
        await hand.to(rows.nth(i), { at: [0.3 + (i % 2) * 0.35, 0.55], ms: i ? 320 : 480, bow: 0.06 });
        await wait(240);
      }
      // Exhibitions: the menu folds into the bar and the list slides up.
      await hand.to(rows.nth(1), { at: [0.5, 0.5], ms: 520 });
      await wait(220);
      await hand.click();
      await wait(900);
      // Up through the rows to the bar, each row its own colour.
      for (const n of [6, 3]) {
        await hand.to(page.locator('.fx-xrow').nth(n), { at: [0.45, 0.5], ms: 380, bow: 0.05 });
        await wait(200);
      }
    },
  },

  {
    name: 'chart',
    async play({ page, hand, wait }) {
      await hand.press('.fx-bar a[data-k="color-chart"]', { settle: 140, ms: 520 });
      await wait(650);
      // The photographs go round with the scroll.
      await hand.to('.fx-chart .fx-reel', { at: [0.55, 0.5], ms: 500 });
      await scrolled(page, hand, (span) => window.film.armChart(span), 900, 1150, 1700);
      await wait(150);
    },
  },

  {
    name: 'about',
    async play({ page, hand, wait }) {
      await hand.press('.fx-bar a[data-k="about"]', { settle: 140, ms: 520 });
      await wait(500);
      await hand.glide(W(page) * 0.62, H(page) * 0.6, { ms: 450 });
      // Typed by the scroll, a letter at a time; the photographs; the record blurring in.
      await scrolled(page, hand, (span) => window.film.armAbout(span), 2600, 3150, 3700);
      await wait(450);
      // The studio, as an art fair: its colour, then the click.
      await hand.to('.fx-go[data-quins]', { at: [0.4, 0.3], ms: 700 });
      await wait(520);
      await hand.click();
      await wait(120);
      await f(page, () => window.film.go('outro'));
    },
  },

  {
    name: 'outro',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.outro.type('Link a la bio'));
      await hand.to('[data-sc="outro"] .fx-sweep', { at: [0.5, 0.55], ms: 650 });
      await wait(380);
      await f(page, () => window.film.outro.swap('Esperem que us agradi'));
      await wait(350);
      await hand.click({ hold: 150 });
      // Back to the first card, empty; the ball goes home: the film starts again from here.
      await f(page, () => window.film.looped());
      await hand.glide(...HOME(page), { ms: 900 });
      await wait(300);
    },
  },
];
