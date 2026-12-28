const ev = require('./harness')('?level=7&play');
console.log(ev(`
  const p = L.player, stone = L.ents.find(e => e.kind === 'boulder');
  Object.assign(p, { x: stone.x - p.w - 2, y: stone.y + stone.h - p.h, vx: 0, vy: 0 });
  const log = []; let prevState = '';
  for (let f = 0; f < 2400 && game.state === 'play'; f++) {
    keys.right = true; step(); pressed.clear();
    if (L.shake > 20 && !log.length) {}
    if ((L.shake || 0) > 0 && (L.shake || 0) >= 18) { if (log[log.length - 1] !== 'impact@' + Math.floor(stone.y / 16)) log.push('impact@' + Math.floor(stone.y / 16)); }
    if (stone.state !== prevState) { log.push(stone.state + '@f' + f + ' row' + Math.floor((stone.y + stone.h) / 16) + ' col' + Math.floor((stone.x + 14) / 16)); prevState = stone.state; }
    render();
  }
  log.join(' > ') + ' | final ' + game.state;
`));
