# Darts camera scorer

Static web app in plain ES modules. No framework, no build step. See README.md for the file map.

- Run: `npm start`. Test: `npm test`, and `npm run test:browser` after changing the camera or `js/app.js`. `npm run test:players` after changing screens, players or statistics. `npm run test:recovery` (about 2 minutes) and `npm run test:long` (about 7 minutes) after changing how darts are scored.
- Keep `js/board.js`, `js/rules.js`, `js/stats.js` and `js/vision.js` free of page code so Node can test them.
- Board coordinates are mm from the bull, x right, y down. `REF` holds the four outer double-ring points that define the view.
- Scores are never stored as totals. `replay(game)` works everything out from the list of turns, so undo and corrections only edit that list.
- Statistics work the same way: `S.past` keeps every game that was left, packed small by `js/stats.js`, and `stats()` replays them. Players are known by name only (`S.people`). `Player 1` and so on are guests without statistics.

## How a dart is scored (`js/app.js`)

1. `search()` finds the board with `findBoard()`. It locks when two looks agree, and looks again if the view changes.
2. `grab()` holds the picture steady, within a few pixels. `follow()` then makes that the phone's new place, so small knocks never add up. `motion()` learns how much this picture normally wobbles.
3. The first still picture goes to `begin()`, which may find darts already in the board: the camera was restarted or the page reloaded. `bareAt()` works out the board behind them from beds of the same colour.
4. Once still, `look()` compares the average of 4 frames with the last settled picture.
5. `findDart()` finds the dart's line and `trace()` follows faint parts to the point. `dartShaped()` turns down people and jumps of the board, which go to `notDart()`. Two looks must agree before it scores.
6. The turn ends when the board matches the empty picture again, or when `dartsGone()` finds bare board where every scored dart was. The second matters: the whole picture often never matches again after a bump, new light or an unseen dart.

Only a finished turn stops the scoring. Any other state that waits must end by itself (`accept()`, `wake()`) and say so in `drawStat()`, or the app goes blind without the player knowing.

## Known limits

- Tuned on a simulated board, not on recorded video of a real one. Real clips would be the best next test material.
- Weak spots: very dim rooms, tight groups that hide the point, cameras more than about 60 degrees to the side.
- The page saves the game in localStorage under `darts-v1`. Keep old saves loading.
