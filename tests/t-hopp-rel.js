// Release animation at Sundtjønna (hoppere.js).
const ev = require('./harness')('?level=5&play');
console.log(ev(`
  L.counts.fisk = +(${process.argv[2] || 9});
  const p = L.player;
  Object.assign(p, { x: 112 * 16, y: 9 * 16 - 22, vx: 0, vy: 0 });
  updateCamera(true);
  const log = [];
  let landed = 0, maxFly = 0;
  for (let i = 0; i < 400 && (!L.done || L.done < 248); i++) {
    const nf = L.hop.flying.length;
    run(1, L.done ? 0 : 1, 0);
    if (L.done && L.hop.flying.length < nf) landed += nf - L.hop.flying.length;
    maxFly = Math.max(maxFly, L.hop.flying.length);
    if (L.done && L.done % 40 === 0) log.push('done=' + L.done + ' released=' + L.hop.released + ' flying=' + L.hop.flying.length + ' face=' + p.face);
  }
  log.join(' | ') + ' | landed before outro: ' + landed + ' / ' + L.counts.fisk + ', bag left: ' + (L.counts.fisk - L.hop.released) + ', player x ' + p.x.toFixed(0) + ', water from x ' + L.hop.rel.wx0;
`));
