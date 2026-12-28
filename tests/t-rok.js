const ev = require('./harness')('?level=7&play');
console.log(ev(`
  const p = L.player; let hits = 0, h = p.hearts, f = 0, stones = 0, seen = new Set(), jumps = 0;
  let stoneHits = 0; const realHurt = hurt; hurt = (pl, fx) => { hits++; if (new Error().stack.includes('rokjikjin')) stoneHits++; realHurt(pl, fx); };
  while (f < 60 * 90 && p.x < 56 * 16) {
    for (const st of L.stones) if (!seen.has(st)) { seen.add(st); stones++; }
    const near = L.stones.some(st => st.x > p.x - 4 && st.x - (p.x + p.w) < 40 && Math.abs(st.y - p.y) < 40);
    keys.right = true; keys.jump = near;
    if (near && p.onGround) { pressed.add('jump'); jumps++; }
    step(); pressed.clear(); f++;
  }
  'reached x tile ' + Math.floor(p.x / 16) + ' in ' + Math.round(f / 60) + 's, stones ' + stones + ', hits ' + hits + ' (stones ' + stoneHits + '), jumps ' + jumps + ', hearts ' + p.hearts;
`));
