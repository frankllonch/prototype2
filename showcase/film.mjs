/**
 * The one-minute film (pages/film.html): the effects of the site, each big in the frame,
 * one flowing into the next, the ball leading. The ball is the site's own, moved by the real
 * mouse; window.film (pages/film.js) sets each stage. Timings in ms at pace 1.
 *
 *  intro: Claudia Valsells → sweep → Nova web → click
 *  paintings arrive one by one into the pile → the scroll deals them into the grid
 *  the pointer is the caption → density and to scale → the tilt
 *  the sweep, big → the menu switchover → written by the scroll → Read more, written in
 *  outro: Link a la bio → Esperem que us agradi → click → black, credits
 */

const W = (page) => page.viewportSize().width;
const H = (page) => page.viewportSize().height;
const f = (page, js, arg) => page.evaluate(js, arg);

export const SCENES = [
  {
    name: 'intro',
    start: '/__showcase/film.html',
    async play({ page, hand, wait }) {
      await page.waitForFunction(() => window.film);
      // The paintings load while the name is typed.
      const ready = f(page, () => window.film.ready);
      await hand.place(W(page) * 0.8, H(page) * 0.68);
      await wait(350);
      await f(page, () => window.film.intro.type('Claudia Valsells'));
      await hand.to('[data-sc="intro"] .fx-sweep', { at: [0.62, 0.55], ms: 750 });
      await wait(450);
      await f(page, () => window.film.intro.swap('Nova web'));
      await wait(380);
      await hand.click({ hold: 140 });
      await ready;
      await f(page, () => window.film.go('art'));
    },
  },

  {
    name: 'paintings',
    async play({ page, hand, wait }) {
      // One by one, quicker and quicker, into a pile.
      const arriving = f(page, () => window.film.arrive());
      await hand.glide(W(page) * 0.66, H(page) * 0.74, { ms: 900 });
      await arriving;
      await wait(250);
      // The scroll deals them out into the grid.
      const dealt = f(page, () => window.film.deal(1100));
      await hand.scroll(1450, { ms: 1500 });
      await dealt;
    },
  },

  {
    name: 'caption',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.captions(true));
      // Across the paintings: each one's name drawn where the ball was, in the negative.
      for (const n of [0, 4, 8, 10]) {
        const at = await f(page, (k) => window.film.at(k), n);
        await hand.glide(at.x, at.y, { ms: 420, bow: 0.08 });
        await wait(380);
      }
    },
  },

  {
    name: 'density',
    async play({ page, hand, wait }) {
      await f(page, () => window.film.controls(true));
      await wait(250);
      for (const [sel, pause] of [['[data-cols="4"]', 850], ['[data-scale="off"]', 850], ['[data-cols="2"]', 850], ['[data-scale="on"]', 750]]) {
        await hand.press(`.fx-controls ${sel}`, { settle: 150, ms: 460 });
        await wait(pause);
      }
    },
  },

  {
    name: 'tilt',
    async play({ page, hand, wait }) {
      // The painting under the ball comes forward and leans towards it.
      const at = await f(page, () => window.film.at(1));
      await hand.glide(at.x, at.y, { ms: 450 });
      await f(page, () => window.film.focus());
      await hand.wander('.fx-p.is-lead', { loops: 1, ms: 2300 });
      // Out of the ball: the next scene.
      await hand.glide(W(page) * 0.3, H(page) * 0.3, { ms: 450 });
      await f(page, () => window.film.go('menu'));
    },
  },

  {
    name: 'sweep',
    async play({ page, hand, wait }) {
      // Down the menu: every name a new colour.
      const rows = page.locator('.fx-menu .fx-rows .fx-sweep');
      for (let i = 0; i < 6; i++) {
        await hand.to(rows.nth(i), { at: [0.3 + (i % 2) * 0.35, 0.55], ms: i ? 330 : 500, bow: 0.06 });
        await wait(250);
      }
      // Back up to Artwork, click: the switchover.
      await hand.to(rows.nth(2), { at: [0.5, 0.5], ms: 500 });
      await wait(220);
      await hand.click();
      await wait(1300);
    },
  },

  {
    name: 'switchover',
    async play({ page, hand, wait }) {
      await hand.press('.fx-bar a[data-k="commissioned"]', { settle: 150, ms: 600 });
      await wait(900);
      await hand.press('.fx-bar a[data-k="about"]', { settle: 150, ms: 500 });
      await wait(600);
    },
  },

  {
    name: 'written',
    async play({ page, hand, wait }) {
      // Written by the scroll.
      await hand.glide(W(page) * 0.62, H(page) * 0.62, { ms: 500 });
      const written = f(page, () => window.film.writeByScroll(1500));
      await hand.scroll(1900, { ms: 2600 });
      await written;
      await wait(250);
      // Read more: the rest arrives a word at a time.
      await hand.press('.fx-more', { at: [0.4, 0.55], settle: 150, ms: 600 });
      await wait(2700);
      await f(page, () => window.film.go('outro'));
    },
  },

  {
    name: 'outro',
    async play({ page, hand, wait }) {
      await wait(150);
      await f(page, () => window.film.outro.type('Link a la bio'));
      await hand.to('[data-sc="outro"] .fx-sweep', { at: [0.5, 0.55], ms: 700 });
      await wait(400);
      await f(page, () => window.film.outro.swap('Esperem que us agradi'));
      await wait(350);
      await hand.click({ hold: 150 });
      await wait(350);
      // The ball steps out of the credits' way.
      await hand.glide(W(page) * 0.8, H(page) * 0.86, { ms: 900 });
      await wait(2400);
    },
  },
];
