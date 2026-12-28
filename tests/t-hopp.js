// Scripted checks for the leaping trout in chapter 5 (hoppere.js).
const ev = require('./harness')('?level=5&play');
console.log(ev(`L.def.id + ' items on lake: ' + L.ents.filter(e => e.type==='item' && e.x < 820).length + ', land fisk items: ' + L.ents.filter(e => e.type==='item').length`));
// 1) Ambient: pin player on boat 2 for 3 minutes, record each leap's peak.
console.log(ev(`
  const boats = L.ents.filter(e => e.type === 'plat');
  const peaks = []; const seen = new Set();
  L.hop.caught = 0;
  for (let i = 0; i < 10800; i++) {
    const b = boats[1];
    Object.assign(L.player, { x: b.x + 15, y: b.y - 22 - 60, vx: 0, vy: 0 }); // hover above so nothing gets caught
    run(1, 0, 0);
    for (const f of L.hop.list) if (f.phase === 'air' && f.vy >= 0 && !seen.has(f)) {
      seen.add(f);
      const d = Math.min(...boats.map(e => Math.abs(e.x + e.w / 2 - f.x)));
      const dp = Math.abs(boats[1].x + 20 - f.x);
      peaks.push({ d, dp, y: f.y });
    }
  }
  const near = peaks.filter(p => p.d <= 60 && p.y < 133 && p.y > 85).length;
  const nearMine = peaks.filter(p => p.dp <= 60).length;
  'leaps/3min: ' + peaks.length + ', peaking within 60px of a boat centre: ' + near + ', near player boat: ' + nearMine +
  ', peak y range ' + Math.min(...peaks.map(p=>p.y)).toFixed(0) + '..' + Math.max(...peaks.map(p=>p.y)).toFixed(0) + ', caught while hovering: ' + (L.counts.fisk||0);
`));
// 2) Direct catch: teleport into a fish mid-air.
console.log(ev(`
  L.counts.fisk = 0;
  let tries = 0;
  while (!L.hop.list.some(f => f.phase === 'air' && f.vy > -0.6) && tries++ < 2000) { const b = L.ents.filter(e=>e.type==='plat')[1]; Object.assign(L.player, { x: b.x + 15, y: b.y - 82, vx: 0, vy: 0 }); run(1,0,0); }
  const f = L.hop.list.find(f => f.phase === 'air' && f.vy > -0.6);
  Object.assign(L.player, { x: f.x - 5 + f.vx, y: f.y - 11 + f.vy, vx: 0, vy: 0 });
  run(1, 0, 0);
  'direct catch -> fisk = ' + L.counts.fisk + ', bubble: ' + (L.player.bubble && L.player.bubble.text);
`));
