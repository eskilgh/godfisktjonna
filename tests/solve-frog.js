// Beam search over hops in the Frogger chapter: proves the cabin is reachable.
const ev = require('./harness')('?level=2&play');
console.log(ev(`
  SFX.hurt = SFX.splash = SFX.flag = () => {};
  const snap = () => JSON.stringify({ p: L.player, lanes: Object.fromEntries(Object.entries(L.lanes).map(([k, l]) => [k, l.items.map(i => i.x)])), t: L.t, cp: L.checkpoint, flags: L.flags, tr: L.triggers, d: L.done });
  const restore = s => { const o = JSON.parse(s); L.player = o.p; for (const [k, xs] of Object.entries(o.lanes)) L.lanes[k].items.forEach((it, i) => it.x = xs[i]); L.t = o.t; L.checkpoint = o.cp; L.flags = o.flags; L.triggers = o.tr; L.done = o.d; L.particles = []; L.floats = []; };
  const ACTS = ['jump', 'left', 'right', 'down', null];
  let beam = [{ s: snap(), score: 0, n: 0 }];
  let found = null, iter;
  for (iter = 0; iter < 400 && !found; iter++) {
    const cands = new Map();
    for (const node of beam) {
      for (const a of ACTS) {
        restore(node.s);
        const h0 = L.player.hearts;
        if (a) pressed.add(a);
        let bad = false;
        for (let f = 0; f < 9; f++) { MODES.frogger.update(); pressed.clear(); if (L.player.hearts < h0) { bad = true; break; } if (L.done) { found = node.n + 1; break; } }
        if (found) break;
        if (bad) continue;
        const p = L.player, row = Math.round(p.y / 16);
        const key = row + ',' + Math.round(p.x / 8);
        const score = -row * 100 - node.n * 0.1;
        const prev = cands.get(key);
        if (!prev || prev.score < score) cands.set(key, { s: snap(), score, n: node.n + 1 });
      }
      if (found) break;
    }
    beam = [...cands.values()].sort((a, b) => b.score - a.score).slice(0, 80);
    if (!beam.length) break;
  }
  found ? 'FROGGER: cabin reached after ' + found + ' moves (~' + Math.round(found * 9 / 60) + ' s)' : 'FROGGER: STUCK at row ' + (beam[0] ? Math.round(JSON.parse(beam[0].s).p.y / 16) : '?');
`));
