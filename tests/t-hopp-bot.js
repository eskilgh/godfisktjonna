// Greedy bot with real physics: rides boat 2, jumps at leaping trout.
const ev = require('./harness')('?level=5&play');
const secs = +process.argv[2] || 180;
console.log(ev(`
  const boats = L.ents.filter(e => e.type === 'plat');
  const p = L.player;
  // Start on boat 2.
  for (let i = 0; i < 5; i++) { Object.assign(p, { x: boats[1].x + 15, y: boats[1].y - 22, vx: 0, vy: 0 }); run(1,0,0); }
  L.checkpoint = { x: p.x, y: p.y, area: 'main' };
  let deaths = 0, firstAt = [], jumps = 0;
  const pc = () => p.x + p.w / 2;
  const myBoat = () => boats.reduce((a, e) => Math.abs(e.x + 20 - pc()) < Math.abs(a.x + 20 - pc()) ? e : a);
  let target = null;
  for (let i = 0; i < ${secs} * 60; i++) {
    const hearts = p.hearts, n0 = L.counts.fisk || 0;
    const b = myBoat();
    let dir = 0, jump = false;
    if (p.onGround) {
      target = L.hop.list.find(f => f.phase === 'air' && f.vy < -1.2 && Math.abs(f.x + f.vx * 18 - pc()) < 36);
      if (target) { jump = true; jumps++; }
      else { const c = b.x + 20; dir = Math.abs(c - pc()) > 6 ? Math.sign(c - pc()) : 0; }
    } else {
      const alive = target && L.hop.list.includes(target) && target.phase === 'air';
      const goal = alive ? target.x : b.x + 20 + b.dx * 10;
      dir = Math.abs(goal - pc()) > 3 ? Math.sign(goal - pc()) : 0;
      jump = alive && p.vy < 0;
    }
    keys.right = dir > 0; keys.left = dir < 0; keys.jump = jump;
    if (jump && p.onGround) pressed.add('jump');
    updateLevel(); pressed.clear();
    if (p.hearts !== hearts) { deaths++; p.hearts = 3; Object.assign(p, { x: boats[1].x + 15, y: boats[1].y - 22, vx: 0, vy: 0 }); }
    if ((L.counts.fisk || 0) > n0) firstAt.push((i / 60).toFixed(0));
  }
  'bot: ' + (L.counts.fisk || 0) + ' fish in ${secs}s, jumps ' + jumps + ', drownings ' + deaths + ', catch times(s): ' + firstAt.join(',');
`));
