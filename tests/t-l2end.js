const ev = require('./harness')('?level=2&play');
console.log(ev(`
  const out = [];
  const p = L.player;
  const boat = L.ents.filter(e => e.type === 'plat').pop();
  boat.x = boat.x1; boat.wait = 50; boat.dir = -1;
  p.x = boat.x + 20; p.y = boat.y - p.h; p.vy = 0; p.ride = boat;
  run(2, 0, false);
  out.push('start p ' + Math.round(p.x) + ',' + Math.round(p.y) + ' gnd ' + p.onGround + ' boat ' + boat.x + '..' + (boat.x + boat.w) + ' y ' + boat.y + ' shore ' + 121 * 16);
  for (let k = 0; k < 8; k++) { run(5, 1, true); out.push('p ' + Math.round(p.x) + ',' + Math.round(p.y) + ' vy ' + p.vy.toFixed(2) + ' gnd ' + p.onGround + ' hearts ' + p.hearts); }
  out.join(' | ');
`));
