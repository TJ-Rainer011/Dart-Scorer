# Darts camera scorer

A web page that watches a real dartboard through a phone camera and keeps score. Plays 101 to 901 and round the clock with up to 8 players. No build step and nothing to install to run it.

## Run it

You need [Node.js](https://nodejs.org) 20 or later.

```
npm start
```

Open http://localhost:8080. The camera works there because browsers trust localhost.

## Use it on a phone

Phones only allow the camera on an https address, so the files need hosting. Any static host works. With GitHub Pages: push this folder to a repository, then Settings > Pages > Deploy from a branch > main, / (root).

Once hosted, it needs no Claude account.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `css/style.css` | The page and its look |
| `js/board.js` | Board measurements in mm, and which bed a point is in |
| `js/rules.js` | Scoring, busts, round the clock, finish hints |
| `js/vision.js` | Finds the board and the darts in camera pixels |
| `js/app.js` | Screens, camera loop, lining up, buttons |
| `serve.mjs` | Local web server |
| `test/` | Tests, and a simulated camera |

## Test it

```
npm test
```

For a full turn in a real browser with the simulated camera:

```
npm install
npx playwright install chromium
npm run test:browser
```

To check that it still sees darts after bumps, new light, people in the way or a stopped camera (about a minute):

```
npm run test:recovery
```

For a long game with changing light, knocks to the phone, darts that push each other over and people walking past (about 7 minutes):

```
npm run test:long
```

It fails if a dart is scored that was never thrown. `TURNS`, `SEED` and `ONLY` change the game, see the top of `test/long-game.mjs`.
