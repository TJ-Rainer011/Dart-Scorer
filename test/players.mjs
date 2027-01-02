// Players, statistics, the Miss button and the home screen icon, in a real browser at phone size. No camera needed.
// SHOTS=folder saves pictures of each screen.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { server } from '../serve.mjs';

await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const url = `http://localhost:${server.address().port}/`;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('darts-v1')));
  const fits = async what => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} is wider than the phone`);
  const add = async name => { await page.fill('#nmI', name); await page.click('#nmF .go'); };

  // a game saved before there were player profiles still opens, and its names become players
  await page.addInitScript(() => {
    if (!localStorage.getItem('darts-v1')) localStorage.setItem('darts-v1', JSON.stringify({ cfg: { mode: 'x01', start: 501, dout: true, names: ['Tom', 'Player 2'], voice: false }, view: 'play', calib: null,
      game: { cfg: { mode: 'x01', start: 501, dout: true, din: false }, names: ['Tom', 'Player 2'], turns: [{ p: 0, darts: [{ s: 20, m: 3 }, { s: 20, m: 3 }, { s: 20, m: 3 }] }, { p: 1, darts: [] }] } }));
  });
  await page.goto(url);
  assert.equal(await page.innerText('#who'), 'Player 2');
  assert.equal(await page.innerText('#others b'), '321');

  // Miss can be reached without scrolling, and works
  const box = await page.locator('#miss').boundingBox();
  assert.ok(box.y + box.height < 420, `Miss is ${Math.round(box.y)} px down the page`);
  assert.ok(box.height >= 56, 'Miss is too small to hit');
  await page.click('#miss');
  assert.equal(await page.innerText('#d0'), 'Miss');
  await fits('the game');
  await shot('game');

  // add a player from the list, which then offers them for good
  await page.click('#newG');
  await page.selectOption('#pn1', '+');
  await add('tom');
  assert.match(await page.innerText('#nmE'), /already/);
  await shot('add');
  await add('Zoë <b>');
  assert.equal(await page.inputValue('#pn1'), 'Zoë <b>');
  assert.equal(await page.locator('#pn0 option[value="Zoë <b>"]').isDisabled(), true); // nobody can play twice
  await page.selectOption('#pn1', '+');
  await page.click('#nmX');
  assert.equal(await page.inputValue('#pn1'), 'Zoë <b>'); // cancelling changes nothing
  await fits('the start page');
  await shot('start');
  await page.click('#start');
  assert.equal((await saved()).past.length, 1); // the game that was left still counts
  for (let i = 0; i < 3; i++) await page.click('#miss');
  await page.click('#next');
  assert.equal(await page.innerText('#who'), 'Zoë <b>');

  // statistics, with the game still going on
  await page.reload();
  await page.click('#newG');
  await page.click('#toStats');
  await shot('players');
  await page.click('#table button:has-text("Tom")');
  const nums = await page.innerText('#stB');
  assert.match(nums, /90\.0\s*Three-dart average|Three-dart average\s*90\.0/); // 180 and three misses
  assert.match(nums, /180s\s*1|1\s*180s/);
  assert.match(nums, /Treble 20s\s*3|3\s*Treble 20s/);
  await fits('the statistics');
  await shot('stats');
  await page.click('#stName');
  await add('Thomas');
  assert.equal(await page.innerText('#stT'), 'Thomas');
  assert.equal((await saved()).past[0].names[0], 'Thomas');
  assert.match(await page.innerText('#stB'), /90\.0/);
  await page.click('#stBack');
  await page.click('#table button:has-text("Zoë")');
  await page.click('#stDel');
  await page.click('#delY');
  assert.deepEqual((await saved()).people, ['Thomas']);
  await page.click('#stBack');
  await page.click('#resume'); // and the game goes on
  assert.equal(await page.innerText('#who'), 'Player 2');

  // winning
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('darts-v1')); s.game.turns = [{ p: 0, darts: [{ s: 20, m: 3 }, { s: 20, m: 3 }] }]; localStorage.setItem('darts-v1', JSON.stringify(s)); });
  await page.reload();
  await page.click('#bd svg', { position: await page.evaluate(() => { const r = document.querySelector('#bd svg').getBoundingClientRect(); return { x: r.width / 2, y: r.height / 2 - 94 / 400 * r.height }; }) });
  assert.match(await page.innerText('#cheer'), /180/);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(500);
  await shot('180');
  await page.waitForTimeout(2600);
  assert.equal(await page.locator('#cheer').isHidden(), true);

  // a name left empty in an old save does not stop the start page
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('darts-v1')); s.cfg.names = ['', 'Thomas']; s.view = 'setup'; localStorage.setItem('darts-v1', JSON.stringify(s)); });
  await page.reload();
  assert.equal(await page.locator('#players select').count(), 2);
  assert.equal(await page.inputValue('#pn0'), 'Player 1');

  // home screen icon
  const icon = await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), list = await (await page.request.get(url + 'manifest.json')).json();
  for (const f of [icon, ...list.icons.map(i => i.src)]) { const r = await page.request.get(url + f); assert.equal(r.status(), 200); assert.equal(r.headers()['content-type'], 'image/png'); }
  assert.deepEqual(errors, []);
  console.log('Players test passed');
} finally {
  await browser.close();
  server.close();
}
