const ev = require('./harness')('?level=7&play');
console.log(ev(`
  const out = [];
  const p = L.player, stone = L.ents.find(e => e.kind === 'boulder');
  // Stand left of the stone on the summit.
  Object.assign(p, { x: stone.x - p.w - 2, y: stone.y + stone.h - p.h, vx: 0, vy: 0 });
  out.push('stone x ' + stone.x + ' edge at ' + 26 * 16);
  let f = 0, states = [];
  while (f < 2000 && game.state === 'play') {
    keys.right = true; step(); pressed.clear(); f++;
    if (!states.length || states[states.length - 1].split('@')[0] !== stone.state) states.push(stone.state + '@' + f);
    if (L.done && !out.some(o => o.startsWith('done'))) out.push('done at frame ' + f + ', stone at ' + Math.round(stone.x) + ',' + Math.round(stone.y) + ', player ' + Math.round(p.x) + ',' + Math.round(p.y) + ' bubble ' + (p.bubble && p.bubble.text));
  }
  out.push('states ' + states.join(' > '));
  out.push('final state ' + game.state + ' cutscene ' + L.cutscene);
  out.join(' | ');
`));
