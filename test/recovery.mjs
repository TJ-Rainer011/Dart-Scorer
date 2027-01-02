// Things that could leave the app blind: after each one it must still see the next dart, and score no other.
// Takes about 2 minutes. ONLY=lampMoved,twist runs just those, JOBS=2 runs fewer at once.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { server } from '../serve.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const SPOTS = [[70, 40], [-60, 60], [30, -70]]; // 15, 7 and 1, well clear of the wires
const LAST = [-70, -45]; // near the edge of the 9
// Each one: what happens (do), how many darts the camera should have scored by then (n), which turn it should be (turn).
const cases = {
  nothing: { n: 0, turn: 1, do: async () => {} },
  lightsDimmed: { n: 0, turn: 1, do: p => p.run(() => { __gain = .55; }) },
  lampMoved: { n: 0, turn: 1, do: p => p.run(() => { __light.side = .9; }) },
  lampMovedMidTurn: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.run(() => { __light.side = .9; }); await sleep(5000); await p.pull(); } },
  phoneMoved: { n: 0, turn: 1, do: p => p.run(() => __knock(25, 10, 1)) },
  phoneMovedMidTurn: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.run(() => __knock(25, 10, 1)); await sleep(5000); await p.pull(); } },
  bumpMidTurn: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.run(() => __knock(5, -4, .5)); await sleep(5000); await p.pull(); } },
  bumpThenThreeDarts: { n: 3, turn: 2, do: async p => { await p.dart(0); await p.dart(1); await p.run(() => __knock(-6, -3, .5)); await sleep(5000); await p.dart(2); await p.pull(); } },
  twist: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.run(() => __knock(0, 0, .8)); await sleep(5000); await p.pull(); } },
  twistThenTwoOut: { n: 2, turn: 2, do: async p => { await p.dart(0); await p.dart(1); await p.run(() => __knock(0, 0, -.8)); await sleep(5000); await p.pull(); } },
  pushedOver: { n: 6, turn: 3, do: async p => { // each dart shoves the ones before it
    await p.run(() => { __nudge = 24; });
    for (const group of [[[70, 40], [78, 52], [60, 50]], [[-60, 60], [-52, 72], [-66, 48]]]) {
      for (const at of group) await p.throw(at);
      await p.pull();
    }
  } },
  personStays: { n: 0, turn: 1, do: async p => { await p.run(() => __walk({ ms: 1500, stop: .4, wait: 8000 })); await sleep(10000); } },
  personStaysMidTurn: { n: 1, turn: 1, do: async p => { await p.dart(0); await p.run(() => __walk({ ms: 1500, stop: .4, wait: 8000 })); await sleep(10000); } },
  dartFallsOut: { n: 2, turn: 1, do: async p => { await p.dart(0); await p.dart(1); await p.run(() => { __darts.shift(); }); } },
  onlyDartFallsOut: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.pull(); } },
  oneLeftIn: { n: 3, turn: 2, do: async p => { for (const i of [0, 1, 2]) await p.dart(i); await p.run(() => { __darts.splice(0, 2); }); await sleep(2500); await p.click('#next'); } },
  nextTapped: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.click('#next'); await sleep(1500); await p.pull(); } },
  unseenDart: { n: 1, turn: 2, do: async p => { await p.run(() => { __light.side = .9; }); await sleep(1500); await p.run(() => { __add(-20, 75); }); await p.ready(); await p.dart(0); await p.pull(); } },
  videoPaused: { n: 0, turn: 1, do: async p => { await p.run(() => document.getElementById('vid').pause()); await sleep(2500); } },
  cameraStopped: { n: 0, turn: 1, do: async p => { await p.run(() => document.getElementById('vid').srcObject.getVideoTracks()[0].stop()); await sleep(7000); } },
  // the camera is stopped and started again, or the page is closed and opened again, in the middle of a game
  restartBoardEmpty: { n: 0, turn: 1, do: async p => { await p.stop(); await p.start(); } },
  restartDartIn: { n: 2, turn: 2, do: async p => { await p.dart(0); await p.stop(); await p.start(); await p.dart(1); await p.pull(); } },
  restartDartInThenPull: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.stop(); await p.start(); await p.pull(); } },
  restartDartTakenOut: { n: 1, turn: 2, do: async p => { await p.dart(0); await p.stop(); await p.run(() => { __darts.length = 0; }); await p.start(); } },
  restartTurnOver: { n: 3, turn: 2, do: async p => { for (const i of [0, 1, 2]) await p.dart(i); await p.stop(); await p.start(); await p.pull(); } },
  restartTurnOverTakenOut: { n: 3, turn: 2, do: async p => { for (const i of [0, 1, 2]) await p.dart(i); await p.stop(); await p.run(() => { __darts.length = 0; }); await p.start(); } },
  restartPhoneMoved: { n: 3, turn: 2, do: async p => { for (const i of [0, 1, 2]) await p.dart(i); await p.stop(); await p.run(() => __knock(40, -25, 2)); await p.start(); await p.pull(); } },
  restartDarker: { n: 3, turn: 2, do: async p => { for (const i of [0, 1, 2]) await p.dart(i); await p.stop(); await p.run(() => { __gain = .6; __light.side = .4; }); await p.start(); await p.pull(); } },
  restartUnknownDart: { n: 0, turn: 1, do: async p => { await p.stop(); await p.run(() => { __add(-20, 75); }); await p.start(); await p.pull(); } },
  restartScoredByHand: { n: 0, turn: 2, do: async p => { await p.stop(); for (let i = 0; i < 3; i++) { await p.click('#miss'); } await p.run(() => { __add(-20, 75); __add(60, -40); }); await p.start(); await p.pull(); } },
  pageReloaded: { n: 3, turn: 2, do: async p => { for (const i of [0, 1, 2]) await p.dart(i); await p.reload(); await p.start(); await p.pull(); } },
  missAbove: { n: 0, turn: 1, at: [0, -196], miss: true, do: async () => {} },
  missLeft: { n: 0, turn: 1, at: [-205, 30], miss: true, do: async () => {} },
  missRight: { n: 0, turn: 1, at: [205, 40], miss: true, do: async () => {} },
  missBelow: { n: 0, turn: 1, at: [40, 200], miss: true, do: async () => {} },
};

await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const failed = [];
async function check(name) {
  const c = cases[name], page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript({ path: new URL('./simulated-camera.js', import.meta.url).pathname });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.click('#start');
  await page.click('#camGo');
  const game = () => page.evaluate(() => {
    const turns = JSON.parse(localStorage.getItem('darts-v1')).game.turns;
    return { turn: turns.length, cam: turns.flatMap(t => t.darts.filter(d => d.cam)) };
  });
  const p = {
    run: f => page.evaluate(f),
    click: s => page.click(s),
    ready: () => page.waitForFunction(() => /^(Watching|Throw dart)/.test(document.getElementById('stat').textContent), null, { timeout: 15000 }),
    throw: async at => {
      const n = (await game()).cam.length;
      await page.evaluate(a => { __add(...a); }, at);
      await page.waitForFunction(n => JSON.parse(localStorage.getItem('darts-v1')).game.turns.flatMap(t => t.darts.filter(d => d.cam)).length > n, n, { timeout: 7000 })
        .catch(() => { throw new Error(`dart at ${at} was not seen`); });
      await sleep(700);
    },
    stop: async () => { await page.click('#camStop'); await sleep(500); },
    start: async () => { await page.click('#camGo'); await page.waitForFunction(() => /^(Watching|Throw dart|Pull)/.test(document.getElementById('stat').textContent), null, { timeout: 15000 }); await sleep(1500); },
    reload: async () => { // the darts stay in the board while the page is away
      const darts = await page.evaluate(() => __darts);
      await page.reload();
      await page.evaluate(d => { __darts.push(...d); }, darts);
    },
    dart: i => p.throw(SPOTS[i]),
    pull: async () => { await page.evaluate(() => { __darts.length = 0; }); await sleep(2500); },
  };
  try {
    await p.ready();
    await sleep(500);
    await c.do(p);
    await sleep(1500);
    await p.ready();
    let g = await game();
    assert.equal(g.cam.length, c.n, `scored ${g.cam.map(d => d.m + 'x' + d.s)}, but ${c.n} thrown`);
    assert.equal(g.turn, c.turn, 'wrong turn');
    const at = c.at || LAST;
    await p.throw(at);
    g = await game();
    assert.equal(g.cam.length, c.n + 1, 'one dart scored more than once');
    const d = g.cam.at(-1);
    if (c.miss) assert.equal(d.m, 0, 'should be a miss');
    else assert.ok(Math.hypot(d.x - at[0], d.y - at[1]) < 25, // poor light can hide the last of the point
      `dart seen at ${d.x.toFixed(0)},${d.y.toFixed(0)}`);
    assert.deepEqual(errors, []);
    console.log(`ok    ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`FAIL  ${name}: ${e.message.split('\n')[0]} | ${await page.innerText('#stat')} | ${errors}`);
  }
  await page.close();
}
try {
  const queue = Object.keys(cases).filter(k => !process.env.ONLY || process.env.ONLY.split(',').includes(k));
  await Promise.all(Array.from({ length: +(process.env.JOBS || 4) }, async () => { while (queue.length) await check(queue.shift()); }));
  assert.deepEqual(failed, []);
  console.log('Recovery test passed');
} finally {
  await browser.close();
  server.close();
}
