// Plays a long game in a real browser while the light drifts, the phone gets knocked, darts push each
// other over and people walk past. Every score must belong to a dart that was thrown.
// TURNS=60 plays longer, SEED=2 plays a different game, ONLY=light,knock,nudge,walk picks the troubles.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { scoreAt, name, wireGap } from '../js/board.js';
import { server } from '../serve.mjs';

const TURNS = +(process.env.TURNS || 24);
const only = (process.env.ONLY ?? 'light,knock,nudge,walk').split(',');
const has = k => only.includes(k);
let seed = +(process.env.SEED || 1) * 7919;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + rnd() * (b - a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const phantoms = [], wrong = [], missed = [], early = [], errors = [];
let thrown = 0;
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript({ path: new URL('./simulated-camera.js', import.meta.url).pathname });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.click('#s9'); // 901 with four players is far more than these turns can finish
  await page.click('#addP');
  await page.click('#addP');
  await page.click('#start');
  await page.click('#camGo');
  await page.waitForFunction(() => document.getElementById('stat').textContent.startsWith('Watching'), null, { timeout: 15000 });

  const start = Date.now();
  const game = () => page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem('darts-v1')).game.turns;
    return { turn: t.length, darts: t[t.length - 1].darts, stat: document.getElementById('stat').textContent, info: document.getElementById('info').textContent };
  });
  let turn = 1, seen = 0, doing = '';
  const note = (list, what) => { list.push(what); console.log(`${((Date.now() - start) / 1000).toFixed(0)}s turn ${turn}: ${what}`); };

  // Watch for ms. Resolves early with the dart when `want` is scored; anything else that appears is a phantom.
  async function watch(ms, want) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) {
      const g = await game();
      if (g.turn !== turn) {
        note(early, `turn ended by itself while ${doing}`);
        turn = g.turn; seen = 0;
      }
      if (g.darts.length > seen) {
        const d = g.darts[g.darts.length - 1];
        if (want) { seen = g.darts.length; return d; }
        note(phantoms, `PHANTOM ${name(d)} at ${Math.round(d.x)},${Math.round(d.y)} while ${doing} | ${g.info}`);
        await page.click(`#d${g.darts.length - 1}`); // take it off, as a player would
        await page.click('#fixR');
      }
    }
    return null;
  }

  for (let n = 0; n < TURNS; n++) {
    const group = [between(-90, 90), between(-90, 90)];
    for (let i = 0; i < 3; i++) {
      // Light: over the game it dims by a third, warms up, and swings from one side to the other.
      if (has('light')) await page.evaluate(([gain, warm, side]) => { __gain = gain; Object.assign(__light, { warm, side }); },
        [1 - .35 * (n * 3 + i) / (TURNS * 3), .12 * (n * 3 + i) / (TURNS * 3), .5 * Math.sin(n / TURNS * 6)]);
      doing = 'nothing happens';
      if (has('knock') && rnd() < .3) {
        const v = [between(-2.5, 3.5), between(-2.5, 3), between(-.12, .12)];
        await page.evaluate(v => __knock(...v), v);
        doing = `the phone is knocked ${v.map(q => q.toFixed(1))}`;
        await watch(1500);
      }
      if (has('walk') && rnd() < .3) {
        const walk = { ms: between(1200, 2600), left: rnd() < .5, ...(rnd() < .6 ? { stop: between(.15, .85), wait: between(800, 4500) } : {}) };
        doing = `someone walks past ${walk.stop ? `and stops at ${walk.stop.toFixed(2)}` : ''}`;
        await watch(await page.evaluate(w => __walk(w), walk) + 900);
      }
      doing = 'waiting for the throw';
      await watch(500);
      // A loose group, so that darts touch, but clear of the wires so that the right score is not in doubt.
      let x, y;
      do { x = group[0] + between(-32, 32); y = group[1] + between(-32, 32); } while (wireGap(x, y) < 4 || Math.hypot(x, y) > 165);
      await page.evaluate(([x, y, nudge]) => { __nudge = nudge; __add(x, y); }, [x, y, has('nudge') ? 14 : 0]);
      thrown++;
      const want = name(scoreAt(x, y));
      doing = `dart ${i + 1} lands`;
      const got = await watch(7000, true);
      if (!got) note(missed, `missed ${want} at ${Math.round(x)},${Math.round(y)} | ${(await game()).stat} | ${(await game()).info}`);
      else if (name(got) !== want) note(wrong, `${want} at ${Math.round(x)},${Math.round(y)} scored as ${name(got)} at ${Math.round(got.x)},${Math.round(got.y)}`);
      doing = `dart ${i + 1} settles`;
      await watch(1200);
    }
    // The player walks up, pulls the darts while in the way, and walks off.
    doing = 'darts are pulled';
    await page.evaluate(() => { __walk({ ms: 1400, stop: .5, wait: 700 }); setTimeout(() => { __darts.length = 0; }, 900); });
    const next = turn + 1;
    let g;
    for (const end = Date.now() + 9000; (g = await game()).turn < next && Date.now() < end;) await sleep(60);
    if (g.turn < next) {
      note(early, `turn did not end after the darts were pulled | ${g.stat} | ${g.info}`);
      await page.evaluate(() => document.getElementById('reset').click()); // "Board is empty"
      if ((await game()).turn < next) await page.click('#next');
      await sleep(1500);
    }
    turn = (await game()).turn; seen = 0;
  }
  console.log(`${thrown} darts in ${TURNS} turns, ${((Date.now() - start) / 1000).toFixed(0)}s: ${phantoms.length} phantom, ${wrong.length} wrong, ${missed.length} missed, ${early.length} turn changes wrong`);
  assert.deepEqual(errors, []);
  assert.equal(phantoms.length, 0, 'scored darts that were never thrown');
  assert.equal(early.length, 0, 'turns ended at the wrong time');
  assert.ok(missed.length <= thrown * .05, 'too many darts were missed');
} finally {
  await browser.close();
  server.close();
}
