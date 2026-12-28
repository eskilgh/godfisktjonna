'use strict';
// Chapter 7 (Rokjikjin): stones break loose from the scree above and come
// rolling and bouncing down the mountainside. Jump over them.

(function () {
  const ROK = LEVELS.find(l => l.id === 'rokjikjin');
  if (!ROK) return;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Surface height (y of the ground top) at world x, scanning down from y0.
  function surfaceAt(x, y0) {
    const tx = Math.floor(x / T);
    for (let ty = Math.max(0, Math.floor(y0 / T)); ty < L.h; ty++) {
      const c = tileAt(tx, ty);
      if (SLOPES.has(c)) return slopeSurface(c, tx, ty, x);
      if (SOLID.has(c)) return ty * T;
    }
    return null;
  }

  ROK.setup = L => {
    L.stones = [];
    L.nextStone = 120;
  };

  ROK.onUpdate = L => {
    const p = L.player, cfg = ROK.rocks;
    const ptx = p.x / T;
    if (!L.done && !L.cutscene && ptx > cfg.from && ptx < cfg.to && --L.nextStone <= 0) {
      L.nextStone = Math.round(rnd(cfg.every[0], cfg.every[1]));
      // Loosen a stone uphill of the player, just beyond the right edge of the view.
      const x = Math.min(p.x + rnd(170, 230), 60 * T);
      const y = surfaceAt(x, 0);
      if (y != null) {
        const r = Math.random() < 0.25 ? 7 : 5;
        L.stones.push({ x: x - r, y: y - r * 2 - 6, w: r * 2, h: r * 2, r, vx: -rnd(0.9, 1.5), vy: 0, spin: 0, life: 900, onGround: false });
        tone(70 + Math.random() * 30, 0.35, 'sawtooth', 0.03, -20);
      }
    }
    for (const st of L.stones) {
      st.life--;
      st.vy = Math.min(st.vy + 0.3, 6);
      st.hitWall = false;
      const vx = st.vx;
      moveX(st, st.vx);
      if (st.hitWall) st.vx = -vx * 0.4;
      st.prevBottom = st.y + st.h;
      const vyBefore = st.vy;
      moveY(st, st.vy);
      if (st.onGround && vyBefore > 2.4) {
        // Bounce off steps and ledges.
        st.vy = -vyBefore * 0.35;
        st.onGround = false;
        puff(st.x + st.r, st.y + st.h, '#a89a80', 5, 1);
        if (Math.abs(st.x - p.x) < 200) tone(90, 0.12, 'triangle', 0.04, -30);
      }
      if (st.onGround && Math.abs(st.vx) < 0.9) st.vx -= 0.04;
      st.spin += st.vx / st.r;
      if (st.x < L.camX - 60 || st.x < 0 || st.y > L.h * T || st.life <= 0) st.dead = true;
      // Hitting the player.
      if (!st.dead && !L.done && overlap(p, { x: st.x + 2, y: st.y + 2, w: st.w - 4, h: st.h - 4 })) {
        st.dead = true;
        for (let i = 0; i < 8; i++) L.particles.push({ x: st.x + st.r, y: st.y + st.r, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.5, life: 35, c: i % 2 ? '#7d828a' : '#5a5e66', s: 2, grav: 0.18 });
        hurt(p, st.x + st.r);
      }
    }
    L.stones = L.stones.filter(st => !st.dead);
  };

  ROK.onDraw = (L, cx, cy) => {
    for (const st of L.stones) {
      const x = st.x + st.r - cx, y = st.y + st.r - cy;
      if (x < -20 || x > VW + 20) continue;
      blob(x + 1, y + 1, st.r, 'rgba(0,0,0,0.25)');
      blob(x, y, st.r, '#7d828a');
      blob(x - st.r * 0.35, y - st.r * 0.35, Math.max(1, Math.round(st.r * 0.4)), '#9aa0a8');
      const a = st.spin;
      R(x + Math.cos(a) * st.r * 0.5, y + Math.sin(a) * st.r * 0.5, 2, 1, '#4e5258');
      R(x + Math.cos(a + 2.5) * st.r * 0.4, y + Math.sin(a + 2.5) * st.r * 0.4, 1, 2, '#4e5258');
    }
  };
})();
