# Showcase

The launch reel: a looping film under a minute of the site's effects, each one big in the frame and
flowing into the next, the ball cursor leading. ‘Claudia Valsells’ → sweep → ‘Nova web’ →
click; the paintings of 2025 and 2026 pop in one by one over the whole frame and float, drifting
from the ball as it goes through (the site's water), the scroll deals them into the grid,
density and to scale, the tilt, the sweep down the menu, the switchover into Exhibitions (the
list slides up), Color Chart (the photographs go round with the scroll), About (written letter
by letter on the click, then the photographs and the record blurring in, with ‘Quins Webs’ as
an art fair; the page goes with its click); then ‘Link a la bio’ → ‘Esperem que us agradi’ →
click → back to the empty first card, the ball where it started, so the video loops. Paintings
and texts are read from the built site (pages/film.html, film.js, film.css; the steps in film.mjs).

`--tour` plays the older version instead: the ball walking the real site page by page
(scenes.mjs).

The pointer is moved with real mouse events, so everything answers exactly as it does
for a visitor (the ball, its wobble on click, the sweep, the paintings' drift, the tilt).

## Run it

Once, in the site folder:

```sh
npm install                       # brings Playwright
npx playwright install chromium   # only if you have no Google Chrome
npm run build                     # if dist/ is not built yet
```

Then:

```sh
npm run showcase                          # watch it play in a window
npm run showcase -- --record              # and record it: showcase/out/showcase-reel.mp4 (needs ffmpeg)
npm run showcase -- --record --format wide    # 16:9 instead of the 9:16 reel (also: square)
npm run showcase -- --only artwork,commissioned   # some scenes only
npm run showcase -- --pace 0.8            # everything 20% quicker (1.2 = slower)
npm run showcase -- --loop                # play it over and over
npm run showcase -- --dist ../some/dist   # another build folder
```

It serves `dist/` itself on port 4400, so localhost:4321 can keep running.

## Change the film

- `film.mjs`: the film's steps, in order (scenes.mjs for --tour). Each one is a few lines: where the ball goes, what it
  clicks, how long it waits. Change texts, order and timings there.
- `pages/film.html`, `film.css`, `film.js`: the film's stage, each effect's look and motion.
- `lib/hand.mjs`: how the hand moves (curves, speed, scroll).
