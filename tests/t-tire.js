// Fish fatigue: strength should fall and pull weaken the longer a fish is hooked.
const ev = require('./harness')('?level=3&play');
console.log(ev(`
  const F = L.fish || Object.values(L).find(v => v && v.fish && v.history);
  const f = { x: 220, y: 140, ty: 140, dir: -1, vx: 0, big: false, t: 0, grams: 1500, state: 'hooked', cool: 0, chaseT: 0 };
  F.fish.push(f); F.fishOn = f; F.lure = { x: f.x, y: f.y }; F.tension = 0.5; F.surge = 0; F.warn = 0; F.surgeCool = 40; F.overT = 0; F.slackT = 0;
  fishSetState(F, 'fight');
  const out = [];
  for (let i = 1; i <= 900 && F.fishOn; i++) {
    // Reel, but let go while the fish runs (as a good player would).
    keys.jump = !(F.surge > 0 || F.warn > 0);
    fishFight(F);
    if (i % 150 === 0) out.push('t=' + (i / 60).toFixed(1) + 's strength ' + Math.round((1 - (f.tire || 0)) * 100) + '% x=' + Math.round(f.x));
  }
  keys.jump = false;
  out.join(' | ');
`));
