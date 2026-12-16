/**
 * The film, scene by scene: the ball is the thread that runs through it. Each scene gets the
 * page and the hand that moves the ball (lib/hand.mjs). Timings are in ms at pace 1.
 *
 * Effects shown, in order: the sweep on the menu, the menu switchover, the pile, the pointer
 * as the caption, the unfold on scroll, density and to-scale, the year rail, the tilt, the
 * views of a painting, the dissolve back, the list hues, the filters, a sheet and its reel,
 * the three-dot expand, Read more written in, What's Color names, About written by the scroll,
 * and the way back to the start page. No scramble and no letter roll: the site doesn't use them.
 */

const W = (page) => page.viewportSize().width;
const H = (page) => page.viewportSize().height;

/** A menu link in the bar. */
const MENU = {
  home: '.top a.wordmark',
  whatsColor: '.top a[href="/whats-color/"]',
  exhibitions: '.top a[href="/exhibitions/"]',
  artwork: '.top a[href="/artwork/"]',
  commissioned: '.top a[href="/commissioned/"]',
  chart: '.top a[href="/color-chart/"]',
  about: '.top a[data-panel-open="about"]',
};

/** Clicks a menu name and waits for its page to be up. */
async function menuTo({ page, hand, wait }, key, path) {
  await hand.press(MENU[key], { settle: 520 });
  if (path) {
    await page.waitForURL((u) => u.pathname === path, { timeout: 15000 });
    await page.waitForLoadState('load');
  }
  await wait(700);
}

/** A row of a list, by its text. */
const row = (page, text) => page.locator('.xrow', { hasText: text }).first();

/** The sheet that is open. */
const OPEN = '.panel.is-open';

export const SCENES = [
  {
    name: 'intro',
    start: '/__showcase/intro.html?driven',
    async play({ page, hand, wait }) {
      // The ball waits off to the lower right while the name is typed.
      await hand.place(W(page) * 0.8, H(page) * 0.7);
      await page.waitForFunction(() => window.card);
      await wait(600);
      await page.evaluate(() => window.card.type('Claudia Valsells'));
      await wait(500);
      await hand.glide(W(page) * 0.64, H(page) * 0.57, { ms: 800 });
      await hand.to('.card-word', { at: [0.6, 0.55], ms: 900 });
      await wait(900);
      await page.evaluate(() => window.card.swap('Nova web'));
      await wait(1100);
      await hand.click({ hold: 160 });
      await page.waitForURL((u) => !u.pathname.includes('__showcase'));
      await page.waitForLoadState('load');
    },
  },

  {
    name: 'start',
    start: '/',
    async play(t) {
      const { page, hand, wait } = t;
      // The film plays with the bar across its middle. The ball runs along the names:
      // every hover draws a new colour from the colours people gave Claudia.
      await wait(1600);
      for (const key of ['whatsColor', 'exhibitions', 'artwork', 'commissioned', 'chart', 'about']) {
        await hand.to(MENU[key], { at: [0.5, 0.55], ms: key === 'whatsColor' ? 1100 : 520, bow: 0.04 });
        await wait(520);
      }
      await hand.to(MENU.commissioned, { ms: 700, bow: 0.06 });
      await wait(300);
      // The switchover: the bar climbs over the film, the colour drops on Artwork.
      await menuTo(t, 'artwork', '/artwork/');
    },
  },

  {
    name: 'artwork',
    start: '/artwork/',
    async play(t) {
      const { page, hand, wait } = t;
      // The pile: every painting gathered in the middle, floating while it waits.
      await wait(1500);
      await hand.glide(W(page) * 0.45, H(page) * 0.42, { ms: 900 });
      await hand.glide(W(page) * 0.6, H(page) * 0.55, { ms: 1100 });
      await wait(600);
      // Scrolling deals them out into the grid.
      await hand.scroll(2600, { ms: 3200 });
      await wait(1500);
      // The pointer becomes the caption: title, size and technique in the negative.
      for (const n of [7, 9, 16]) {
        await hand.to(page.locator('.tile').nth(n), { ms: 600 });
        await wait(600);
      }
      // Density: the row height changes and every painting travels to its new place.
      for (const label of ['50', '100', '25']) {
        await hand.press(page.locator('button.control', { hasText: new RegExp(`^${label}$`) }), { settle: 300, ms: 700 });
        await wait(900);
      }
      // Equal heights, then back to scale.
      await hand.press(page.locator('button.control', { hasText: 'Equal' }), { settle: 300, ms: 600 });
      await wait(1100);
      await hand.press(page.locator('button.control', { hasText: 'To scale' }), { settle: 300, ms: 600 });
      await wait(1000);
      // The year rail.
      await hand.press('a.year >> text=2021', { settle: 300, ms: 800 });
      await wait(1500);
      // A painting.
      const tile = page.locator('.tile[data-year="2021"]').nth(2);
      await hand.to(tile, { ms: 800 });
      await wait(700);
      await hand.click();
      await page.waitForURL((u) => /\/artwork\/.+\//.test(u.pathname), { timeout: 15000 });
      await page.waitForLoadState('load');
      await wait(1200);
      // It leans towards the ball.
      await hand.wander('.detail-plate', { loops: 1, ms: 2800 });
      await wait(300);
      // Its other pictures: the wall photograph.
      if (await page.locator('.detail-thumb').count() > 1) {
        await hand.press(page.locator('.detail-thumb').nth(1), { settle: 300 });
        await wait(1500);
        await hand.press(page.locator('.detail-thumb').nth(0), { settle: 300, ms: 600 });
        await wait(1200);
      }
      // Next painting, then back to the grid: it dissolves in at its place.
      await hand.press('main a:has-text("Next")', { settle: 350 });
      await page.waitForLoadState('load');
      await wait(1500);
      await hand.press('a.detail-close', { settle: 350 });
      await page.waitForURL((u) => u.pathname === '/artwork/', { timeout: 15000 });
      await wait(1600);
      await menuTo(t, 'commissioned', '/commissioned/');
    },
  },

  {
    name: 'commissioned',
    start: '/commissioned/',
    async play(t) {
      const { page, hand, wait } = t;
      await wait(900);
      // Each row answers in a colour of its own.
      for (const text of ['Terra Rossa', 'Tones Collection', 'Color Atlas', 'Edges Collection', 'Kamanar']) {
        await hand.to(row(page, text), { at: [0.35, 0.5], ms: 520, bow: 0.05 });
        await wait(420);
      }
      // The filters: the other groups fold away, and come back.
      await hand.press('a.hrow:not(.xrow) >> text=Education', { settle: 300, ms: 900 });
      await wait(1500);
      await hand.press('a.hrow:not(.xrow) >> text=Education', { settle: 300, ms: 300 });
      await wait(1400);
      // A sheet: Santa & Cole.
      await hand.press(row(page, 'Santa & Cole'), { at: [0.3, 0.5], settle: 400, ms: 1000 });
      await wait(1800);
      // Its reel.
      for (let i = 0; i < 2; i++) {
        await hand.press(`${OPEN} .sheet-next`, { settle: i ? 200 : 450, ms: 700 });
        await wait(1000);
      }
      // The three dots: the masthead turns its corner, the text opens out.
      await hand.press(`${OPEN} .sheet-more`, { settle: 400, ms: 1000 });
      await wait(2000);
      await hand.scroll(500, { ms: 1200 });
      await wait(500);
      await hand.press(`${OPEN} .sheet-more`, { settle: 400, ms: 900 });
      await wait(2000);
      await hand.press(`${OPEN} .panel-close`, { settle: 400, ms: 900 });
      await wait(1300);
      await menuTo(t, 'exhibitions', '/exhibitions/');
    },
  },

  {
    name: 'exhibitions',
    start: '/exhibitions/',
    async play(t) {
      const { page, hand, wait } = t;
      await wait(900);
      for (const text of ['Moll de', 'Painting as a gift', 'Transitions', 'Color Dialogues', "What’s Color (I)"]) {
        await hand.to(row(page, text), { at: [0.3, 0.5], ms: 480, bow: 0.04 });
        await wait(380);
      }
      // Art fairs only, then everything again.
      await hand.press('a.hrow:not(.xrow) >> text=Art fairs', { settle: 300, ms: 900 });
      await wait(1700);
      await hand.press('a.hrow:not(.xrow) >> text=Art fairs', { settle: 300, ms: 400 });
      await wait(1500);
      // Transitions.
      await hand.press(row(page, 'Transitions'), { at: [0.25, 0.5], settle: 400, ms: 900 });
      await wait(1900);
      await hand.press(`${OPEN} .sheet-next`, { settle: 450, ms: 700 });
      await wait(1100);
      await hand.press(`${OPEN} .panel-close`, { settle: 400, ms: 1000 });
      await wait(1100);
      await menuTo(t, 'chart', '/color-chart/');
    },
  },

  {
    name: 'chart',
    start: '/color-chart/',
    async play(t) {
      const { page, hand, wait } = t;
      await wait(1600);
      // The reel turns with the scroll, the columns come in one after another.
      await hand.glide(W(page) * 0.55, H(page) * 0.5, { ms: 700 });
      await hand.scroll(900, { ms: 2200 });
      await wait(500);
      await hand.scroll(-900, { ms: 1600 });
      await wait(300);
      await hand.to('a.chart-order', { at: [0.4, 0.5], ms: 900 });
      await wait(1300);
      await menuTo(t, 'whatsColor', '/whats-color/');
    },
  },

  {
    name: 'whats-color',
    start: '/whats-color/',
    async play(t) {
      const { page, hand, wait } = t;
      await wait(1400);
      // The names rise under the note.
      await hand.glide(W(page) * 0.5, H(page) * 0.55, { ms: 800 });
      await hand.scroll(800, { ms: 1800 });
      await wait(1500);
      for (const name of ['Marta D. Riezu', 'Luís Cerveró', 'Irene Royo']) {
        await hand.to(page.locator('.wc-name', { hasText: name }).first(), { ms: 650 });
        await wait(500);
      }
      // A name opens its edition, the answer brought forward.
      await hand.press(page.locator('.wc-name', { hasText: 'Carlota Guerrero' }).first(), { settle: 400, ms: 800 });
      await page.waitForLoadState('load');
      await wait(2600);
      const more = page.locator('button, a', { hasText: /^Read more$/i }).filter({ visible: true }).first();
      if (await more.count()) {
        await hand.press(more, { settle: 400, ms: 900 });
        await wait(2800);
      }
      await hand.scroll(700, { ms: 1800 });
      await wait(900);
      await menuTo(t, 'about');
      await wait(400);
    },
  },

  {
    name: 'about',
    start: '/#about',
    async play(t) {
      const { page, hand, wait } = t;
      // About rises and its lead is written by the scroll.
      await wait(2600);
      await hand.glide(W(page) * 0.52, H(page) * 0.6, { ms: 900 });
      for (let i = 0; i < 3; i++) {
        await hand.scroll(800, { ms: 1700 });
        await wait(400);
      }
      // Close, then back to the start: the film comes back and the bar comes down to its middle.
      await hand.press(page.locator('.about-close').filter({ visible: true }), { settle: 400, ms: 1000 });
      await wait(1200);
      await hand.press(MENU.home, { settle: 500, ms: 1100 });
      await page.waitForURL((u) => u.pathname === '/', { timeout: 15000 }).catch(() => {});
      await wait(3600);
    },
  },

  {
    name: 'outro',
    start: '/__showcase/outro.html?driven',
    async play({ page, hand, go, wait }, { first }) {
      if (!first) await go('/__showcase/outro.html?driven');
      await page.waitForFunction(() => window.card);
      await hand.place(W(page) * 0.25, H(page) * 0.66);
      await wait(500);
      await page.evaluate(() => window.card.type('Link a la bio'));
      await wait(500);
      await hand.to('.card-word', { at: [0.45, 0.55], ms: 1100 });
      await wait(900);
      await page.evaluate(() => window.card.swap('Esperem que us agradi'));
      await wait(1100);
      await hand.to('.card-word', { at: [0.55, 0.55], ms: 500 });
      await wait(300);
      await hand.click({ hold: 160 });
      await wait(3800);
    },
  },
];
