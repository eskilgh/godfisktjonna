const ev = require('./harness')('?level=8&play');
console.log(ev(`
  const out = [];
  out.push('grid ' + L.w + 'x' + L.h + ' molter ' + L.molter.length + ' timerMax ' + Math.round(L.timerMax / 60) + 's');
  // BFS route on tiles, then steer toward the next tile centre.
  function route(from, to) {
    const prev = new Map(), key = (x, y) => x + ',' + y, q = [from];
    prev.set(key(...from), null);
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      if (x === to[0] && y === to[1]) break;
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h || prev.has(key(nx, ny)) || MAZE_BLOCK.has(L.rows[ny][nx])) continue;
        prev.set(key(nx, ny), [x, y]); q.push([nx, ny]);
      }
    }
    const path = []; let cur = to;
    while (cur && !(cur[0] === from[0] && cur[1] === from[1])) { path.unshift(cur); cur = prev.get(key(...cur)); }
    return path;
  }
  const p = L.player, tile = () => [Math.floor((p.x + 6) / 16), Math.floor((p.y + 6) / 16)];
  function walkTo(target, maxFrames) {
    let path = route(tile(), target), f = 0;
    while (path.length && f < maxFrames && !L.done) {
      const [tx, ty] = path[0], cx = tx * 16 + 2, cy = ty * 16 + 2;
      keys.right = p.x < cx - 1; keys.left = p.x > cx + 1; keys.down = p.y < cy - 1; keys.jump = p.y > cy + 1;
      step(); pressed.clear(); f++;
      if (Math.abs(p.x - cx) <= 1.3 && Math.abs(p.y - cy) <= 1.3) path.shift();
      if (L.cut > 0) { keys.right = keys.left = keys.down = keys.jump = false; }
    }
    keys.right = keys.left = keys.down = keys.jump = false;
    return f;
  }
  let frames = 0;
  while ((L.counts.molte || 0) < 8) {
    const t = tile();
    const next = L.molter.filter(m => !m.taken).map(m => ({ m, d: route(t, [Math.floor((m.x + 3) / 16), Math.floor((m.y + 3) / 16)]).length })).sort((a, b) => a.d - b.d)[0];
    frames += walkTo([Math.floor((next.m.x + 3) / 16), Math.floor((next.m.y + 3) / 16)], 2000);
  }
  out.push('8 molter after ' + Math.round(frames / 60) + 's');
  frames += walkTo([L.endCell.cx * 3 + 1, L.endCell.cy * 3 + 1], 5000);
  for (let i = 0; i < 200; i++) { step(); pressed.clear(); frames++; }
  out.push('at Renselskaret: phase ' + L.phase + ' storfisk ' + L.counts.storfisk + ' timer ' + Math.round(L.timer / 60) + 's');
  const f0 = frames;
  frames += walkTo([L.startCell.cx * 3 + 1, L.startCell.cy * 3 + 1], 9000);
  for (let i = 0; i < 5; i++) { step(); pressed.clear(); }
  out.push('back at boat after ' + Math.round((frames - f0) / 60) + 's, timer left ' + Math.round(L.timer / 60) + 's, done ' + L.done + ', hearts ' + p.hearts);
  for (let i = 0; i < 260; i++) { step(); pressed.clear(); }
  out.push('state ' + game.state);
  out.join(' | ');
`));
