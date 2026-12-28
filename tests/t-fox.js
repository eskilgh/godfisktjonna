const ev = require('./harness')('?level=9&play');
console.log(ev(`
  const out = [], p = L.player;
  out.push('snares ' + L.snares.length);
  const sn = L.snares[0];
  // 1) Dawdle: walk up to trigger the race, then wait – the fox should win.
  Object.assign(p, { x: sn.item.x - 190, y: sn.item.y - 20, vx: 0, vy: 0 });
  for (let i = 0; i < 30; i++) { step(); pressed.clear(); }
  out.push('fox started: ' + !!sn.fox + ' speed ' + (sn.fox && sn.fox.speed.toFixed(2)));
  for (let i = 0; i < 600 && sn.item; i++) { step(); pressed.clear(); }
  out.push('waited -> item ' + (sn.item ? 'still there' : 'taken') + ', refill ' + sn.refill + ', bubble ' + (p.bubble && p.bubble.text));
  for (let i = 0; i < 620; i++) { step(); pressed.clear(); }
  out.push('after refill: item ' + !!sn.item);
  // 2) Race: start far away and run straight at the next snare.
  const s2 = L.snares[1];
  Object.assign(p, { x: s2.item.x - 205, y: s2.item.y - 30, vx: 0, vy: 0 });
  const c0 = L.counts.rype || 0;
  for (let i = 0; i < 400 && s2.item; i++) { keys.right = true; keys.jump = i % 30 < 12; if (i % 30 === 0) pressed.add('jump'); step(); pressed.clear(); }
  keys.right = keys.jump = false;
  out.push('raced -> rype ' + c0 + '→' + (L.counts.rype || 0) + ', fox mode ' + (s2.fox ? s2.fox.mode : 'gone'));
  out.join(' | ');
`));
