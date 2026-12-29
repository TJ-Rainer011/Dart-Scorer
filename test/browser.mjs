// Plays a turn in a real browser with a simulated camera.
// First time: npm install, then npx playwright install chromium
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { server } from '../serve.mjs';

await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript({ path: new URL('./simulated-camera.js', import.meta.url).pathname });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.click('#start');
  await page.click('#camGo');
  const says = text => page.waitForFunction(t => document.getElementById('stat').textContent.startsWith(t), text, { timeout: 15000 });
  await says('Watching. Throw dart 1');
  const spots = [[0, -103, 'T20'], [-76, 105, '7'], [107, 78, '15']];
  for (const [i, [x, y, want]] of spots.entries()) {
    await page.evaluate(([x, y]) => __add(x, y), [x, y]);
    await page.waitForSelector(`#d${i}:not([disabled])`, { timeout: 8000 });
    const got = (await page.innerText(`#d${i}`)).replace('?', '');
    console.log(`dart ${i + 1}: ${got}`);
    assert.equal(got, want);
  }
  await page.evaluate(() => { __darts.length = 0; });
  await page.waitForFunction(() => document.getElementById('who').textContent === 'Player 2', null, { timeout: 8000 });
  assert.deepEqual(errors, []);
  console.log('Browser test passed');
} finally {
  await browser.close();
  server.close();
}
