'use strict';
// Chapter 5 «Otervind»: leaping trout ("hoppere") to catch from the rowboats,
// a sinkbalje (zinc tub) that fills up as you catch them, and the release into
// Sundtjønna at the end. Hooks onto the level def (see game.js loadLevel).
(() => {
  const OTER = LEVELS.find(l => l.id === 'otervind');
  if (!OTER) return;

  const RIPPLE = [40, 62];      // frames of telltale ripple before a leap
  const GAP = [45, 100];        // frames between leaps
  const MAX_LIVE = 5;
  const FISH_G = 0.1;           // gravity on a leaping fish
  const REACH = 60;             // px from a boat centre a leap may peak

  const rnd = (a, b) => a + Math.random() * (b - a);

  // Top of the water column at world x (cached per tile column), or null.
  const tops = {};
  function waterTop(x) {
    const tx = Math.floor(x / T);
    if (!(tx in tops)) {
      tops[tx] = null;
      for (let ty = 0; ty < L.h; ty++) if (tileAt(tx, ty) === '~') { tops[tx] = ty * T; break; }
    }
    return tops[tx];
  }
  // Same wave as drawWater, so ripples sit on the visible surface.
  const surfY = (x, top) => top + 3 + Math.round(Math.sin((x + L.t * 0.6) / 7) * 1.2);

  function lakeSpan() {
    let x0 = Infinity, x1 = -Infinity;
    for (const e of L.ents) if (e.type === 'plat') { x0 = Math.min(x0, e.x0); x1 = Math.max(x1, e.x1 + e.w); }
    return { x0: x0 + 20, x1: x1 - 20 };
  }

  // Where a boat's centre will be in n frames (ping-pong, ignoring waits).
  function boatAt(e, n) {
    const len = e.x1 - e.x0;
    let s = (e.x - e.x0) + e.dir * e.speed * Math.max(0, n - (e.wait || 0));
    s = ((s % (2 * len)) + 2 * len) % (2 * len);
    return e.x0 + (s > len ? 2 * len - s : s) + e.w / 2;
  }

  function splash(x, y, n, big) {
    for (let i = 0; i < n; i++) {
      L.particles.push({
        x: x + rnd(-3, 3), y, vx: rnd(-0.9, 0.9), vy: -rnd(0.8, big ? 2.4 : 1.8), grav: 0.15,
        life: 16 + Math.random() * 10, c: Math.random() < 0.4 ? '#eef4f8' : L.theme.water2, s: 1,
      });
    }
    L.hop.rings.push({ x, top: waterTop(x), t: 0, max: big ? 30 : 22 });
  }
  function onScreen(x) { return x > L.camX - 8 && x < L.camX + VW + 8; }
  function plop(x, pitch) {
    if (onScreen(x) && typeof tone === 'function') tone(pitch, 0.09, 'sine', 0.035, -pitch * 0.5);
  }

  // ---------- leaps ----------
  function spawn() {
    const H = L.hop, p = L.player, span = lakeSpan();
    const boats = L.ents.filter(e => e.type === 'plat');
    const pc = p.x + p.w / 2;
    for (let tries = 0; tries < 8; tries++) {
      const rip = Math.round(rnd(RIPPLE[0], RIPPLE[1]));
      // Mostly ordinary leaps, some barely breaking the surface, some big ones.
      const kind = Math.random();
      const vy = -(kind < 0.25 ? rnd(1.4, 2.6) : kind < 0.8 ? rnd(2.6, 4.2) : rnd(4.2, 5.6));
      const tPeak = -vy / FISH_G;
      let dir = Math.random() < 0.5 ? -1 : 1;
      const vx = rnd(0.2, 0.9);
      let peakX;
      if (Math.random() < 0.6 && boats.length) {
        // Near the boat closest to the player, where it will be at the peak.
        const b = boats.reduce((a, e) => Math.abs(e.x + e.w / 2 - pc) < Math.abs(a.x + a.w / 2 - pc) ? e : a);
        peakX = boatAt(b, rip + tPeak) + (Math.random() < 0.5 ? -1 : 1) * rnd(24, REACH);
      } else {
        peakX = rnd(Math.max(span.x0, L.camX + 16), Math.min(span.x1, L.camX + VW - 16));
      }
      let x = peakX - dir * vx * tPeak;
      if (x < span.x0 || x > span.x1) { dir = -dir; x = peakX - dir * vx * tPeak; }
      const land = x + dir * vx * tPeak * 2;
      if (x < span.x0 || x > span.x1 || land < span.x0 - 10 || land > span.x1 + 10) continue;
      if (waterTop(x) == null || waterTop(land) == null) continue;
      // Not up through a hull.
      if (boats.some(e => x > e.x - 6 && x < e.x + e.w + 6)) continue;
      H.list.push({ x, y: 0, vx: vx * dir, vy, top: waterTop(x), phase: 'ripple', t: 0, rip, ph: Math.random() * 6 });
      return true;
    }
    return false;
  }

  function catchFish(f) {
    const p = L.player;
    f.phase = 'gone';
    const n = L.counts.fisk = (L.counts.fisk || 0) + 1;
    L.hop.caught++;
    SFX.pick();
    floatText(f.x, f.y - 6, '+1', '#ffe9a0');
    puff(f.x, f.y, '#dfeaf0', 6, 0.8);
    const req = (L.def.req || {}).fisk || 8;
    const line = n === req ? '«Nå har vi nok! Opp til Sundtjønna med dem!»'
      : L.hop.caught === 1 ? '«Fikk den! Oppi baljen!»'
      : n === 3 ? '«Den skal vokse seg stor i Sundtjønna!»'
      : n === 4 ? '«Kilosørreter var ikke uvanlig!»'
      : null;
    if (line && (!p.bubble || n === req)) say(p, line, 120);
  }

  function updateLeaps() {
    const H = L.hop, p = L.player, span = lakeSpan();
    const near = L.camX < span.x1 + 20 && L.camX + VW > span.x0 - 20 && !L.done;
    if (near && --H.cd <= 0) {
      H.cd = Math.round(rnd(GAP[0], GAP[1]));
      if (H.list.filter(f => f.phase !== 'gone').length < MAX_LIVE) spawn();
    }
    for (const f of H.list) {
      f.t++;
      if (f.phase === 'ripple') {
        if (f.t >= f.rip) {
          f.phase = 'air'; f.t = 0; f.y = f.top + 3;
          splash(f.x, f.top + 3, 7, false);
          plop(f.x, 760);
          if (!H.seen && onScreen(f.x) && !p.bubble) { H.seen = true; say(p, '«En hopper!»', 70); }
        }
      } else if (f.phase === 'air') {
        f.x += f.vx; f.y += f.vy; f.vy += FISH_G;
        if (f.t % 6 === 0) L.particles.push({ x: f.x - Math.sign(f.vx) * 5, y: f.y, vx: 0, vy: 0.2, grav: 0.1, life: 14, c: L.theme.water2, s: 1 });
        // Caught by jumping into it; a fish sliding past a standing player escapes.
        // Touching a fish is enough – standing on a boat, walking or jumping
        // (the reach includes the tub held in front).
        const reach = { x: p.x - 3, y: p.y - 2, w: p.w + 6, h: p.h + 2 };
        if (overlap(reach, { x: f.x - 8, y: f.y - 6, w: 16, h: 12 })) { catchFish(f); continue; }
        const top = waterTop(f.x);
        if (f.vy > 0 && (top == null ? f.y > f.top + 3 : f.y >= top + 3)) {
          f.phase = 'gone';
          if (top != null) { splash(f.x, top + 3, 9, true); plop(f.x, 520); }
        }
      }
    }
    H.list = H.list.filter(f => f.phase !== 'gone');
    for (const r of H.rings) r.t++;
    H.rings = H.rings.filter(r => r.t < r.max);
  }

  // ---------- release into Sundtjønna ----------
  function tubCount() { return Math.max(0, (L.counts.fisk || 0) - L.hop.released); }
  // The sinkbalje is carried in front with both hands. x0/y0: top-left of the
  // 13x7 tub (handles included); x, y: middle of the opening (release point).
  function tubPos(p) {
    const sway = p.onGround ? 0 : (p.vy < 0 ? 1 : -1);
    const x0 = Math.round(p.x - 2 + (p.face < 0 ? 0 : 1)), y0 = Math.round(p.y + 13 + sway);
    return { x0, y0, x: x0 + 6, y: y0 - 1 };
  }

  function updateRelease() {
    const H = L.hop, p = L.player;
    if (!L.done) return;
    if (!H.rel) {
      const n = tubCount();
      const pc = p.x + p.w / 2;
      // Nearest water to the right of the player (Sundtjønna), else left.
      let wx0 = null;
      for (let d = 0; d < 12 * T && wx0 == null; d += 4) if (waterTop(pc + d) != null) wx0 = pc + d;
      H.rel = { n, every: n ? Math.max(5, Math.min(20, Math.floor(170 / n))) : 0, wx0, k: 0 };
      p.face = wx0 != null && wx0 < pc ? -1 : 1;
    }
    const R0 = H.rel;
    p.face = R0.wx0 != null && R0.wx0 < p.x ? -1 : 1;
    if (R0.wx0 != null && R0.k < R0.n && L.done >= 24 + R0.k * R0.every) {
      const b = tubPos(p);
      let tx = R0.wx0 + 10 + ((R0.k * 23) % 70) + rnd(-4, 4);
      if (waterTop(tx) == null) tx = R0.wx0 + 8;
      const top = waterTop(tx), tf = rnd(26, 32), gg = 0.2;   // low arc, under the win bubble
      const y0 = b.y + 2, ty = top + 3;
      H.flying.push({ x: b.x, y: y0, vx: (tx - b.x) / tf, vy: (ty - y0 - 0.5 * gg * tf * tf) / tf, g: gg, top });
      H.released++; R0.k++;
      tone(980 + R0.k * 40, 0.05, 'triangle', 0.025);
    }
    for (const f of H.flying) {
      f.x += f.vx; f.y += f.vy; f.vy += f.g;
      if (f.vy > 0 && f.y >= f.top + 3) {
        f.done = true;
        splash(f.x, f.top + 3, 10, true);
        plop(f.x, 480 + Math.random() * 120);
      }
    }
    H.flying = H.flying.filter(f => !f.done);
  }

  // ---------- drawing ----------
  function drawFish(x, y, vx, vy, cx, cy) {
    const img = SPR.items.fisk;
    const flip = vx > 0;
    let a = flip ? Math.atan2(vy, vx) : Math.atan2(-vy, -vx);
    a = Math.round(a / (Math.PI / 8)) * (Math.PI / 8);
    g.save();
    g.translate(Math.round(x - cx), Math.round(y - cy));
    g.rotate(a);
    g.imageSmoothingEnabled = false;
    if (flip) g.scale(-1, 1);
    g.drawImage(img, -6, -4);
    g.restore();
  }

  function drawRing(x, top, r, alpha, cx, cy) {
    const sy = surfY(x, top) - cy;
    g.fillStyle = `rgba(225,236,244,${alpha.toFixed(2)})`;
    const n = Math.max(6, Math.round(r * 2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.fillRect(Math.round(x + Math.cos(a) * r - cx), Math.round(sy + 1 + Math.sin(a) * r * 0.3), 1, 1);
    }
  }

  // Sinkbalje: K outline, R rim, i inside (water or shade), H handle, S hand,
  // G galvanised zinc, g spangle highlight, D rib.
  const TUB = [
    '.KRRRRRRRRRK.',
    'KiiiiiiiiiiiK',
    'KiiiiiiiiiiiK',
    'HKRRRRRRRRRKH',
    'SKGGgGGGgGGKS',
    '.KDDDDDDDDDK.',
    '..KKKKKKKKK..',
  ];
  const TUB_PAL = { K: '#2e3338', R: '#c8cfd4', H: '#5c646b', G: '#9aa3aa', g: '#d4dade', D: '#737c84' };

  function drawTub(p, cx, cy) {
    const n = tubCount();
    const b = tubPos(p);
    const x0 = b.x0 - cx, y0 = b.y0 - cy;
    const lvl = n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : 3;
    const skin = (SPR.players[game.charKey].normal.def.pal || {}).S || '#f0c29b';
    // Fish poking up above the rim (drawn first so the rim cuts them off).
    const spots = [2, 9, 4, 7, 1, 10];   // towards the sides, clear of the face
    const shown = Math.min(n, spots.length);
    for (let i = 0; i < shown; i++) {
      const fx = x0 + spots[i];
      const bob = (Math.floor((L.t + i * 23) / 14) % 3 === 0 ? 1 : 0);
      // Side fish stick up higher; the middle ones stay low under the chin.
      const up = (i === 2 || i === 3) ? 0 : (lvl >= 3 ? 1 : 0) + (i < 2 ? 1 : 0) - bob;
      const fy = y0 - up;
      if (i % 2 === 0) {
        // Tail: a little V.
        R(fx - 1, fy - 1, 1, 1, '#2e3a2a'); R(fx + 1, fy - 1, 1, 1, '#2e3a2a');
        R(fx, fy, 1, 2, '#7d9a6a');
      } else {
        // Head with an eye.
        R(fx, fy - 1, 2, 2, '#7d9a6a'); R(fx, fy - 1, 1, 1, '#1b1d20'); R(fx + 1, fy, 1, 1, '#e9e4d0');
      }
    }
    TUB.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        let c = ch === 'S' ? skin : TUB_PAL[ch];
        if (ch === 'i') {
          // Rows 1-2 are the inside: shade when empty, water rising with the catch.
          const wet = j === 2 ? lvl >= 1 : lvl >= 2;
          c = wet ? (j === 1 || lvl === 1 ? '#5f97c4' : '#4a7fae') : (j === 1 ? '#3d4349' : '#555d64');
          if (wet && lvl >= 3 && j === 1 && (i + Math.floor(L.t / 8)) % 5 === 0) c = '#cfe3f2';
        }
        if (c) R(x0 + i, y0 + j, 1, 1, c);
      }
    });
    // Brimming over: water shows on the back rim.
    if (lvl >= 3) R(x0 + 3, y0, 7, 1, '#8cb8da');
  }

  OTER.setup = Lv => {
    for (const k in tops) delete tops[k];
    Lv.hop = { list: [], rings: [], flying: [], cd: 50, caught: 0, released: 0, seen: false, rel: null };
    // Debug: ?fisk=N starts with N fish in the tub.
    if (typeof params !== 'undefined' && +params.get('fisk')) Lv.counts.fisk = +params.get('fisk');
  };

  OTER.onUpdate = Lv => {
    updateLeaps();
    updateRelease();
    // Now and then a fish thrashes and water splashes out of the tub.
    const n = tubCount(), p = Lv.player;
    if (n && Math.random() < 0.006 + 0.003 * Math.min(n, 10)) {
      const b = tubPos(p);
      for (let i = 0; i < 3; i++) {
        Lv.particles.push({ x: b.x + rnd(-4, 4), y: b.y0 - 1, vx: rnd(-0.6, 0.6), vy: -rnd(0.8, 1.6), grav: 0.15, life: 14, c: Lv.theme.water2, s: 1 });
      }
    }
  };

  OTER.onDraw = (Lv, cx, cy) => {
    const H = Lv.hop;
    for (const r of H.rings) {
      if (r.top == null) continue;
      const k = r.t / r.max;
      drawRing(r.x, r.top, 2 + k * 9, 0.9 * (1 - k), cx, cy);
    }
    for (const f of H.list) {
      if (f.phase === 'ripple') {
        // Dark shape under the surface and widening rings: a leap is coming.
        const k = f.t / f.rip;
        const sy = surfY(f.x, f.top) - cy;
        const sx = Math.round(f.x - cx + Math.sin(L.t * 0.15 + f.ph) * 2);
        g.fillStyle = `rgba(22,36,48,${(0.25 + 0.4 * k).toFixed(2)})`;
        g.fillRect(sx - 5, Math.round(sy + 4 - k * 2), 10, 2);
        g.fillRect(sx - 3, Math.round(sy + 3 - k * 2), 5, 1);
        const ph = (f.t % 22) / 22;
        drawRing(f.x, f.top, 2 + ph * 6, 0.75 * (1 - ph) * (0.4 + 0.6 * k), cx, cy);
        if (k > 0.5) drawRing(f.x, f.top, 1 + ((f.t + 11) % 22) / 22 * 6, 0.5 * k, cx, cy);
      } else {
        drawFish(f.x, f.y, f.vx, f.vy, cx, cy);
      }
    }
    for (const f of H.flying) drawFish(f.x, f.y, f.vx, f.vy, cx, cy);
  };

  OTER.drawPlayer = (Lv, p, cx, cy) => {
    if (p.inv > 0 && Math.floor(p.inv / 4) % 2) return;
    const set = SPR.players[game.charKey][Lv.theme.winter ? 'winter' : 'normal'];
    drawSprite(humanFrame(set, p), p.x - 3 - cx, p.y - 2 - cy, p.face < 0);
    drawTub(p, cx, cy);
  };
})();
