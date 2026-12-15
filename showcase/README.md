# Showcase

A self-running tour of the site for the launch reel. The ball cursor is the thread: it
types in on a ‘Claudia Valsells’ card that becomes ‘Nova web’, clicks through, and tries
every effect on the real site with the real content, then ends on ‘Link a la bio’ →
‘Esperem que us agradi’ → a black card with the credits.

The pointer is moved with real mouse events, so everything answers exactly as it does
for a visitor (the ball, its wobble on click, the sweep, the names over paintings, the tilt).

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
npm run showcase -- --dist ../some/dist   # another build folder
```

It serves `dist/` itself on port 4400, so localhost:4321 can keep running.

## Change the film

- `scenes.mjs`: the scenes, in order. Each one is a few lines: where the ball goes, what it
  clicks, how long it waits. Change texts, order and timings there.
- `pages/intro.html`, `pages/outro.html`: the title cards (texts in `data-from`/`data-to`).
  `pages/cards.css` for their look. Open them by hand at
  `http://127.0.0.1:4400/__showcase/intro.html` while a run is going and they play on their own.
- `lib/hand.mjs`: how the hand moves (curves, speed, scroll).
