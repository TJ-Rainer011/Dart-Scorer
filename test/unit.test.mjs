import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAt, N } from '../js/board.js';
import { replay, route } from '../js/rules.js';
import { stats, pack, unpack, isGuest } from '../js/stats.js';
import { REF, ap, homog, findBoard, dartShaped, dartsGone } from '../js/vision.js';

const D = (s, m = 1) => ({ s, m });
const play = (cfg, ...turns) => replay({ cfg, names: ['A'], turns: turns.map(darts => ({ p: 0, darts })) });
const x01 = { mode: 'x01', start: 101, dout: true, din: false };
const clock = { mode: 'clock', cbull: true, cskip: false };

test('positions score correctly', () => {
  assert.deepEqual(scoreAt(0, 0), D(25, 2));
  assert.deepEqual(scoreAt(0, -103), D(20, 3));
  assert.deepEqual(scoreAt(166, 0), D(6, 2));
  assert.deepEqual(scoreAt(0, 130), D(3, 1));
  assert.deepEqual(scoreAt(-180, 0), D(0, 0));
});

test('finishing on a double wins', () => {
  const r = play(x01, [D(20, 3), D(1), D(20, 2)]);
  assert.equal(r.P[0].left, 0);
  assert.equal(r.last.won, true);
});

test('leaving 1, going below 0 or finishing on a single is a bust', () => {
  for (const darts of [[D(20, 3), D(20, 2)], [D(20, 3), D(19, 3)], [D(20, 3), D(1), D(20), D(20)].slice(0, 3)]) {
    const r = play({ ...x01, start: darts.length == 3 ? 81 : 101 }, darts);
    assert.equal(r.last.bust, true);
    assert.equal(r.P[0].left, darts.length == 3 ? 81 : 101);
  }
});

test('double to start ignores darts before the double', () => {
  assert.equal(play({ ...x01, din: true }, [D(20), D(10, 2), D(1)]).P[0].left, 80);
});

test('round the clock goes 1 to 20 then bull', () => {
  const turns = Array.from({ length: 7 }, (_, i) => [1, 2, 3].map(j => (i * 3 + j == 21 ? D(25) : D(i * 3 + j))));
  assert.equal(play(clock, ...turns).last.won, true);
  assert.equal(play({ ...clock, cskip: true }, [D(1, 3), D(4, 2), D(6)]).P[0].target, 7);
});

test('finish hints', () => {
  assert.equal(route(170, 3, true), 'T20  T20  Bull');
  assert.equal(route(40, 1, true), 'D20');
  assert.equal(route(169, 3, true), undefined);
});

// Paint a board seen from an angle, then check that it is found with 20 at the top.
function paint(corners, w, h) {
  const inv = homog(corners, REF), im = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = ap(inv, x, y), r = Math.hypot(X, Y), { s, m } = scoreAt(X, Y), dark = N.indexOf(s) % 2 == 0;
    const c = r > 226 ? [140, 132, 120] : r > 170 ? [23, 20, 15] : s == 25 ? (m == 2 ? [184, 48, 44] : [31, 122, 76])
      : m > 1 ? (dark ? [184, 48, 44] : [31, 122, 76]) : dark ? [33, 29, 24] : [220, 205, 164];
    im.set([...c, 255], (y * w + x) * 4);
  }
  return im;
}

test('finds a board seen from the side', () => {
  const w = 640, h = 480, corners = [[345, 118], [418, 258], [312, 372], [228, 222]];
  const r = findBoard(paint(corners, w, h), w, h);
  assert.ok(r, 'board not found');
  REF.forEach((p, i) => {
    const [x, y] = ap(r.H, ...p);
    assert.ok(Math.hypot(x - corners[i][0], y - corners[i][1]) < 4, `corner ${i} is off`);
  });
});

test('does not see a board in a plain picture', () => {
  assert.equal(findBoard(new Uint8ClampedArray(320 * 240 * 4).fill(120), 320, 240), null);
});

// A change in the picture as findDart() describes it: the point at 0,0, the dart running along x and 150 px long.
const change = (len, sure, ...boxes) => {
  const pts = [];
  for (const [x0, y0, x1, y1] of boxes) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) pts.push(x, y);
  return { x: 0, y: 0, ux: 1, uy: 0, far: 150, len, sure, pts };
};
const BOARD = 270000; // pixels, as in the simulated camera
const dart = [[0, -5, 110, 5], [110, -18, 150, 18]];

test('a dart counts as a dart, even when it pushes others over', () => {
  assert.equal(dartShaped(change(150, true, ...dart), BOARD), true);
  assert.equal(dartShaped(change(150, true, ...dart, [20, 40, 130, 52], [110, 55, 150, 75]), BOARD), true);
});

test('people and a board that has jumped do not count as darts', () => {
  assert.equal(dartShaped(change(30, false, [0, -60, 14, 60]), BOARD), false, 'edge of a person');
  assert.equal(dartShaped(change(150, true, [0, -60, 150, 60]), BOARD), false, 'someone standing in the way');
  assert.equal(dartShaped(change(390, false, ...Array.from({ length: 12 }, (_, i) => [0, i * 30 - 180, 390, i * 30 - 177])), BOARD), false, 'wires all over the board');
});

test('darts count as out once their places look like bare board, whatever the light does', () => {
  const w = 120, h = 90, inDart = i => i % w >= 40 && i % w < 80 && (i / w | 0) >= 40 && (i / w | 0) < 46;
  const picture = (light, dart) => Uint8ClampedArray.from({ length: w * h * 4 }, (_, j) => (dart && inDart(j >> 2) ? 40 : 200) * light);
  const spot = Uint8Array.from({ length: w * h }, (_, i) => inDart(i) ? 1 : 0), was = [40 * 6 * 160 * 3], empty = picture(1, false);
  assert.equal(dartsGone(empty, picture(1, true), spot, was, w), false);
  assert.equal(dartsGone(empty, picture(.6, true), spot, was, w), false, 'dimmer, dart still in');
  assert.equal(dartsGone(empty, picture(.6, false), spot, was, w), true, 'dimmer, dart out');
  assert.equal(dartsGone(empty, picture(1, false), spot, [], w), false, 'no darts to look for');
});

test('statistics add up over games, and survive being packed', () => {
  const T20 = D(20, 3), miss = D(0, 0), g = (names, ...turns) => ({ cfg: { ...x01, start: 501 }, names, turns: turns.map(([p, ...darts]) => ({ p, darts })) });
  const one = g(['Ann', 'Player 2'], [0, T20, T20, T20], [1, D(1), D(1), D(1)], [0, T20, T20, T20], [1, D(5)], [0, T20, D(19, 3), D(12, 2)]); // nine darts
  const two = g(['Bob', 'ann '], [0, D(25, 2), miss, { ...miss, auto: 1 }], [1, D(20), D(20, 2), T20]);
  const [a, b, c] = stats([one, two].map(x => unpack(JSON.parse(JSON.stringify(pack(x, 1))))), ['Ann', 'Bob', 'Cat']);
  assert.deepEqual([a.games, a.wins, a.darts, a.points, a.s180, a.s100, a.t20, a.trebles, a.doubles], [2, 1, 12, 621, 2, 1, 8, 9, 2]);
  assert.deepEqual([a.best, a.finish, a.fewest, a.favourite, a.misses], [180, 141, 9, 20, 0]);
  assert.equal(a.average.toFixed(2), '155.25');
  assert.deepEqual([b.games, b.wins, b.bulls, b.misses, b.best], [1, 0, 1, 1, 50]); // the miss the app filled in is not theirs
  assert.deepEqual([c.games, c.average], [0, 0]);
});

test('a bust scores nothing but counts as three darts', () => {
  const [a] = stats([{ cfg: x01, names: ['Ann'], turns: [{ p: 0, darts: [D(20, 3), D(20, 3)] }, { p: 0, darts: [D(20)] }] }], ['Ann']);
  assert.deepEqual([a.darts, a.points, a.best], [4, 20, 20]);
});

test('names a new game starts with are guests', () => {
  assert.equal(isGuest('Player 3'), true);
  assert.equal(isGuest('Playera'), false);
});
