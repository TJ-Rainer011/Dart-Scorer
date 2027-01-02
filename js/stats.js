// Player statistics: pure functions, no page code. Everything is worked out by replaying games, as in rules.js.
import { replay } from './rules.js';

export const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const isGuest = n => /^player \d+$/i.test(n.trim()); // the names a new game starts with: nobody in particular

/* Finished and abandoned games are kept small: a turn is [player, 'T20 5 M'], where M is a miss and a small m one the
   app filled in because the turn was ended early. */
const code = d => !d.m ? (d.auto ? 'm' : 'M') : ['', '', 'D', 'T'][d.m] + d.s;
const decode = c => c == 'm' ? { s: 0, m: 0, auto: 1 } : c == 'M' ? { s: 0, m: 0 }
  : { s: +c.replace(/\D/g, ''), m: c[0] == 'T' ? 3 : c[0] == 'D' ? 2 : 1 };
export const pack = (g, when) => ({ when, cfg: g.cfg, names: g.names, turns: g.turns.filter(t => t.darts.length).map(t => [t.p, t.darts.map(code).join(' ')]) });
export const unpack = o => ({ cfg: o.cfg, names: o.names, turns: o.turns.map(([p, t]) => ({ p, darts: t.split(' ').map(decode) })) });
export const played = g => g.turns.some(t => t.darts.some(d => !d.auto));

const blank = name => ({ name, games: 0, wins: 0, darts: 0, points: 0, average: 0, firstDarts: 0, firstPoints: 0, firstNine: 0, best: 0, s180: 0, s140: 0, s100: 0,
  t20: 0, trebles: 0, doubles: 0, bulls: 0, outer: 0, misses: 0, finish: 0, fewest: 0, clockWins: 0, clockBest: 0, beds: {}, favourite: 0, recent: [] });

/* One set of numbers for each name, over all the games given (as played, not packed), oldest first. */
export function stats(games, names) {
  return names.map(name => {
    const s = blank(name);
    for (const g of games) {
      const p = g.names.findIndex(n => same(n, name));
      if (p < 0 || !g.turns.some(t => t.p == p && t.darts.some(d => !d.auto))) continue;
      const x = g.cfg.mode == 'x01', end = replay(g).P[p];
      let n = 0;
      s.games++;
      g.turns.forEach((t, i) => {
        if (t.p != p || !t.darts.length) return;
        const r = replay({ ...g, turns: g.turns.slice(0, i + 1) }).last;
        for (const d of t.darts) {
          if (d.auto) continue;
          if (!d.m) s.misses++;
          else s.beds[d.s] = (s.beds[d.s] || 0) + 1;
          if (d.m == 3) { s.trebles++; if (d.s == 20) s.t20++; }
          if (d.s == 25) d.m == 2 ? s.bulls++ : s.outer++;
          else if (d.m == 2) s.doubles++;
        }
        if (!x) return;
        if (n < 9) { s.firstDarts += r.bust ? 3 : t.darts.length; s.firstPoints += r.total; }
        n += r.bust ? 3 : t.darts.length;
        if (r.total > s.best) s.best = r.total;
        if (r.total == 180) s.s180++; else if (r.total >= 140) s.s140++; else if (r.total >= 100) s.s100++;
        if (r.won && r.total > s.finish) s.finish = r.total;
      });
      if (x) {
        s.darts += end.n; s.points += end.pts;
        s.recent.push(end.n ? end.pts / end.n * 3 : 0);
        // fewest darts only means something for one length of game: the usual 501
        if (end.won && g.cfg.start == 501 && (!s.fewest || end.n < s.fewest)) s.fewest = end.n;
      } else if (end.won) { s.clockWins++; if (!s.clockBest || end.n < s.clockBest) s.clockBest = end.n; }
      if (end.won) s.wins++;
    }
    s.average = s.darts ? s.points / s.darts * 3 : 0;
    s.firstNine = s.firstDarts ? s.firstPoints / s.firstDarts * 3 : 0;
    s.favourite = +(Object.entries(s.beds).sort((a, b) => b[1] - a[1])[0] || [0])[0];
    s.recent = s.recent.slice(-10);
    return s;
  });
}
