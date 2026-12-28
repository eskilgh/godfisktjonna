const ev = require('./harness')('?level=8&play');
console.log(ev(`
  const p = L.player, m = L.molter[0];
  Object.assign(p, { x: m.x - 3, y: m.y - 3 });
  step(); pressed.clear();
  const first = (p.bubble && p.bubble.text) + ' / F: ' + (L.froydis.bubble && L.froydis.bubble.text);
  for (let i = 0; i < 115; i++) { step(); pressed.clear(); }
  'pick -> I: ' + first + ' || after 2 s -> I: ' + (p.bubble && p.bubble.text) + ' / F: ' + (L.froydis.bubble && L.froydis.bubble.text);
`));
