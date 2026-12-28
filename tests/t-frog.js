const ev = require('./harness')('?level=2&play');
console.log(ev(`
  const out = [];
  const p = L.player;
  out.push('mode ' + L.mode + ' rows ' + L.h + ' start ' + p.x / 16 + ',' + p.y / 16);
  const hop = (k, n = 12) => { pressed.add(k); step(); pressed.clear(); for (let i = 0; i < n; i++) { step(); pressed.clear(); } };
  hop('jump'); hop('jump');
  out.push('after 2 hops row ' + Math.round(p.y / 16) + ' hearts ' + p.hearts + ' caption ' + (L.caption && L.caption.text.slice(0, 30)));
  // Teleport next to the goal and hop in.
  Object.assign(p, { x: 10 * 16, y: 2 * 16 }); hop('jump', 4);
  out.push('goal: done=' + L.done + ' bubble ' + (p.bubble && p.bubble.text));
  for (let i = 0; i < 260; i++) { step(); pressed.clear(); }
  out.push('state ' + game.state);
  out.join(' | ');
`));
