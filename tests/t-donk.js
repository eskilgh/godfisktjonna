const ev = require('./harness')('?level=4&play');
console.log(ev(`
  const log = [];
  const p = L.player;
  let rests = 0, quote = null, sweatMax = 0, minStam = 1, t = 0;
  // Drive right, jumping when blocked or at gaps.
  for (let i = 0; i < 6000 && !L.done; i++) {
    const d = p.dk;
    const ahead = Math.floor((p.x + p.w + 6) / T), feet = Math.floor((p.y + p.h + 2) / T);
    const wall = isSolid(ahead, Math.floor((p.y + p.h - 4) / T));
    const hole = !isSolid(ahead, feet) && !isSolid(ahead, feet + 1);
    const j = p.onGround && (wall || hole) && i % 4 === 0;
    keys.right = true; keys.left = false; keys.jump = j || (!p.onGround && p.vy < 0);
    if (j) pressed.add('jump');
    const wasRest = d && d.rest > 0;
    updateLevel(); pressed.clear();
    if (p.dk) {
      minStam = Math.min(minStam, p.dk.stam);
      if (p.dk.rest > 0 && !wasRest) { rests++; quote = p.bubble && p.bubble.text; log.push('rest at tile ' + Math.round(p.x/16) + ' frame ' + i + ' quote ' + quote); }
      const sw = L.particles.filter(q => q.grav === 0.12).length; sweatMax = Math.max(sweatMax, sw);
      if (i % 300 === 0) log.push('f' + i + ' x=' + Math.round(p.x/16) + ' stam=' + p.dk.stam.toFixed(2) + ' spd=' + (p.speedMul||1).toFixed(2) + ' w=' + p.w + ' hearts=' + p.hearts);
    }
    t = i;
  }
  log.push('done=' + L.done + ' frames=' + t + ' rests=' + rests + ' minStam=' + minStam.toFixed(2) + ' sweatMax=' + sweatMax + ' eirikNPC=' + L.ents.some(e => e.id === 'eirik'));
  log.join(String.fromCharCode(10));
`));
