# Darts camera scorer

Static web app in plain ES modules. No framework, no build step. See README.md for the file map.

- Run: `npm start`. Test: `npm test`, and `npm run test:browser` after changing the camera or `js/app.js`. `npm run test:long` (about 7 minutes) after changing how darts are scored.
- Keep `js/board.js`, `js/rules.js` and `js/vision.js` free of page code so Node can test them.
- Board coordinates are mm from the bull, x right, y down. `REF` holds the four outer double-ring points that define the view.
- Scores are never stored as totals. `replay(game)` works everything out from the list of turns, so undo and corrections only edit that list.

## How a dart is scored (`js/app.js`)

1. `search()` finds the board with `findBoard()`. It locks when two looks agree, and looks again if the view changes.
2. `grab()` holds the picture steady, within a few pixels. `follow()` then makes that the phone's new place, so small knocks never add up. `motion()` learns how much this picture normally wobbles.
3. Once still, `look()` compares the average of 4 frames with the last settled picture.
4. `findDart()` finds the dart's line and `trace()` follows faint parts to the point. `dartShaped()` turns down people and jumps of the board, which go to `notDart()`. Two looks must agree before it scores.
5. When the board matches the empty picture again, the turn ends.

## Known limits

- Tuned on a simulated board, not on recorded video of a real one. Real clips would be the best next test material.
- Weak spots: very dim rooms, tight groups that hide the point, cameras more than about 60 degrees to the side.
- The page saves the game in localStorage under `darts-v1`. Keep old saves loading.
