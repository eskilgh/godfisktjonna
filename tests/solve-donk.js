// Beam-search bot: proves each level's goal is reachable with real physics.
// Usage (from the repo root): node tests/solve.js <level> [beam]
const fs = require('fs'), vm = require('vm');
const ctxStub = new Proxy({}, { get: (t, k) => k === 'createImageData' ? ((w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })) : k === 'measureText' ? (s => ({ width: String(s).length * 5 })) : (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => (t[k] = v, true) });
const mkCanvas = () => ({ width: 0, height: 0, getContext: () => ctxStub, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) });
const level = +process.argv[2] || 1;
const sandbox = {
  console, Math, JSON, performance: { now: () => 0 }, innerWidth: 960, innerHeight: 540,
  document: { getElementById: mkCanvas, createElement: mkCanvas, querySelectorAll: () => [] },
  addEventListener() {}, requestAnimationFrame() {}, location: { search: `?level=${level}&play&stamina=1` },
  URLSearchParams, window: {}, BEAM: +process.argv[3] || 30,
};
vm.createContext(sandbox);
for (const f of [...fs.readFileSync(__dirname + '/../game/index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) vm.runInContext(fs.readFileSync('game/' + f, 'utf8'), sandbox, { filename: f });
vm.runInContext(`
  SFX.talk = () => {};
  const snap = () => JSON.stringify({ p: L.player, e: L.ents, c: L.counts, t: L.t, cp: L.checkpoint, d: L.done });
  const restore = s => { const o = JSON.parse(s); L.player = o.p; L.ents = o.e; L.counts = o.c; L.t = o.t; L.checkpoint = o.cp; L.done = o.d; L.particles = []; L.floats = []; L.rain = []; L.snow = []; for (const e of L.ents) if (e.type === 'plat') {} ; relink(); };
  // Player.ride references a platform object; re-link it after JSON round trip.
  function relink() { const p = L.player; if (p.ride) p.ride = L.ents.find(e => e.type === 'plat' && e.x0 === p.ride.x0 && e.y === p.ride.y) || null; }
  const vertical = L.h > 20;
  const goal = () => L.ents.find(e => e.type === 'goal');
  const progress = () => vertical ? (L.h * 16 - L.player.y) : L.player.x;
  const ACTIONS = [
    { r: 1, j: 0 }, { r: 1, j: 1 }, { r: 0, j: 0 }, { r: -1, j: 0 }, { r: -1, j: 1 }, { r: 1, j: 2 }, { r: -1, j: 2 },
  ];
  let beam = [{ s: snap(), score: progress(), best: progress(), path: '' }];
  let found = null, iter = 0;
  const FR = 8;
  while (!found && iter < 900) {
    iter++;
    const cands = new Map();
    for (const node of beam) {
      for (const a of ACTIONS) {
        restore(node.s);
        const h0 = L.player.hearts, cp0 = JSON.stringify(L.checkpoint);
        let dead = false;
        for (let f = 0; f < FR; f++) {
          keys.right = a.r > 0; keys.left = a.r < 0;
          keys.jump = a.j === 1 ? true : a.j === 2 ? f < 3 : false;
          if (a.j && f === 0) pressed.add('jump');
          updateLevel();
          pressed.clear();
          if (L.player.inv === 60 && Math.abs(L.player.x - L.checkpoint.x) < 1 && Math.abs(L.player.y - L.checkpoint.y) < 1) { dead = true; break; }
          if (L.player.hearts < 2) { dead = true; break; }
          const g = goal();
          if (g && overlap(L.player, g)) { found = node.path + a.r + a.j; break; }
        }
        if (found) break;
        if (dead) continue;
        const pr = progress();
        const best = L.player.onGround ? Math.max(node.best, pr) : node.best;
        const key = Math.round(L.player.x / 6) + ',' + Math.round(L.player.y / 6) + ',' + (L.player.ride ? Math.round(L.player.ride.x / 12) : '-');
        const score = best * 1 + pr * 0.3 + L.player.hearts * 40 - (L.player.onGround ? 0 : 15);
        const prev = cands.get(key);
        if (!prev || prev.score < score) cands.set(key, { s: snap(), score, best, path: node.path + a.r + a.j });
      }
      if (found) break;
    }
    beam = [...cands.values()].sort((a, b) => b.score - a.score).slice(0, BEAM);
    if (!beam.length) break;
    if (iter % 50 === 0) console.log('iter', iter, 'best', Math.round(beam[0].best / 16));
  }
  console.log(JSON.stringify(L.counts), L.player.w, L.player.dk && L.player.dk.stam); console.log(found ? 'LEVEL ' + ${level} + ': goal reached after ' + Math.round(iter * FR / 60) + 's of game time' : 'LEVEL ' + ${level} + ': STUCK, best tile ' + (beam[0] ? Math.round(beam[0].best / 16) : '?'));
`, sandbox);
