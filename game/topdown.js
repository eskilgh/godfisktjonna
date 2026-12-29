'use strict';
// Top-down "Frogger" mode used by chapter 2 (Over Namsvatnet).
// The level is a grid of rows (top = goal). Water rows have drifting logs and
// boats to ride; land rows can have mosquito swarms and lemmings crossing.
// One key press = one hop. Seen from above.

const FROG = {
  sprites: null,
  // Tiles: g grass, f bog, s shore, d dock, w water, b bog hole (deadly),
  // T tree, r rock, n boathouse, m farmhouse, H cabin (goal).
  blocking: new Set(['T', 'r', 'n', 'm']),
  deadly: new Set(['w', 'b']),
  carriers: new Set(['log', 'boat', 'bigboat']),
};

function frogSprites() {
  if (FROG.sprites) return FROG.sprites;
  const players = {}, npcs = {};
  for (const [k, def] of Object.entries(CHARACTERS)) players[k] = buildTopDown(def);
  for (const [k, def] of Object.entries(NPCS)) npcs[k] = buildTopDown(def);
  FROG.sprites = { players, npcs };
  return FROG.sprites;
}

function frogLane(spec, W) {
  const span = spec.len + spec.gap;
  const n = Math.ceil((W * T + spec.len + 32) / span) + 1;
  const items = [];
  for (let i = 0; i < n; i++) items.push({ x: (spec.offset || 0) + i * span - span, rider: i === 1 ? spec.rider || null : null, ph: Math.random() * 6 });
  return { ...spec, span, total: n * span, items, carry: FROG.carriers.has(spec.kind) };
}

MODES.frogger = {
  load(def, index) {
    const spec = def.frog;
    const W = spec.rows[0].length, H = spec.rows.length;
    const lanes = {};
    for (const l of spec.lanes) lanes[l.row] = frogLane(l, W);
    const st = spec.start;
    const Lf = {
      mode: 'frogger', def, index, theme: def.theme, w: W, h: H, rows: spec.rows, lanes,
      t: 0, counts: {}, particles: [], floats: [], caption: null, done: 0, camX: 0, camY: 0, fade: null,
      rain: [], snow: [],
      ents: (spec.npcs || []).map(n => ({ type: 'npc', id: n.id, quotes: n.quotes, x: n.tx * T, y: n.ty * T, w: 16, h: 16, qi: 0, cool: 40, dir: n.dir ?? 2 })),
      triggers: (spec.triggers || []).map(tr => ({ ...tr, fired: false })),
      flags: (spec.checkpoints || []).map(c => ({ ...c, active: false })),
      player: { x: st.tx * T, y: st.ty * T, w: 16, h: 16, hearts: 3, inv: 0, hop: null, dir: 0, holdT: 0, bubble: null, bump: 0 },
      checkpoint: { x: st.tx * T, y: st.ty * T },
    };
    Lf.bg = null;
    Lf.tileCanvas = frogRenderTiles(Lf);
    frogSprites();
    Lf.camY = clamp(Lf.player.y - VH * 0.6, 0, H * T - VH);
    return Lf;
  },

  update() {
    L.t++;
    const p = L.player;
    for (const lane of Object.values(L.lanes)) {
      for (const it of lane.items) {
        it.x += lane.dir * lane.speed;
        if (lane.dir > 0 && it.x > L.w * T + 16) it.x -= lane.total;
        if (lane.dir < 0 && it.x + lane.len < -16) it.x += lane.total;
      }
    }
    if (L.done) {
      if (p.bubble && --p.bubble.t <= 0) p.bubble = null;
      updateParticles();
      if (++L.done > 250) startOutro();
      return;
    }
    frogPlayer(p);
    frogNpcs(p);
    if (p.bubble && --p.bubble.t <= 0) p.bubble = null;
    if (L.caption && --L.caption.t <= 0) L.caption = null;
    updateParticles();
    const target = clamp(p.y - VH * 0.55, 0, L.h * T - VH);
    L.camY += (target - L.camY) * 0.12;
  },

  draw() { frogDraw(); },

  drawText() {
    const cy = L.camY;
    for (const f of L.flags) {
      if (!f.active) continue;
    }
    drawEntityBubbles([...L.ents, L.player], 0, cy);
    for (const f of L.floats) {
      font(5 * S);
      sx.globalAlpha = Math.min(1, f.t / 20);
      sx.textAlign = 'center';
      sx.fillStyle = '#1b1a22';
      sx.fillText(f.text, f.x * S + S * 0.5, (f.y - cy) * S + S * 0.5);
      sx.fillStyle = f.color;
      sx.fillText(f.text, f.x * S, (f.y - cy) * S);
      sx.globalAlpha = 1;
      sx.textAlign = 'left';
    }
    drawHUD();
    if (L.caption) drawCaption();
    // A gentle hint at the start, up top: the player starts on the bottom row.
    if (L.t < 360 && !L.done) {
      font(4.6 * S, 'bold');
      sx.textAlign = 'center';
      sx.globalAlpha = Math.min(1, (360 - L.t) / 60);
      sx.lineWidth = Math.max(2, S * 0.8);
      sx.strokeStyle = 'rgba(20,22,30,0.85)';
      const hint = byInput('↑ ↓ ← →  ett hopp per trykk', 'Styrekorset: ett hopp per trykk');
      sx.strokeText(hint, screen.width / 2, 30 * S);
      sx.fillStyle = '#ffe14a';
      sx.fillText(hint, screen.width / 2, 30 * S);
      sx.globalAlpha = 1;
      sx.textAlign = 'left';
    }
  },
};

const FROG_DX = [0, 1, 0, -1], FROG_DY = [-1, 0, 1, 0];

function frogTile(col, row) {
  if (row < 0 || row >= L.h || col < 0 || col >= L.w) return 'r';
  return L.rows[row][col];
}

function frogItemUnder(lane, cx) {
  return lane.items.find(it => cx > it.x + 2 && cx < it.x + lane.len - 2);
}

function frogPlayer(p) {
  if (p.inv > 0) p.inv--;
  if (p.bump > 0) p.bump--;
  // Input: one hop per press, repeat while held.
  const held = keys.jump ? 0 : keys.right ? 1 : keys.down ? 2 : keys.left ? 3 : -1;
  p.holdT = held >= 0 ? p.holdT + 1 : 0;
  let dir = pressed.has('jump') ? 0 : pressed.has('right') ? 1 : pressed.has('down') ? 2 : pressed.has('left') ? 3 : -1;
  if (dir < 0 && held >= 0 && p.holdT > 16 && p.holdT % 9 === 0) dir = held;

  if (p.hop) {
    const h = p.hop;
    h.t++;
    const f = h.t / h.n;
    // Keep drifting with the log we jumped from while sideways-hopping on water.
    if (h.drift) { h.fx += h.drift; h.tx += h.drift; }
    p.x = h.fx + (h.tx - h.fx) * f;
    p.y = h.fy + (h.ty - h.fy) * f;
    if (h.t >= h.n) { p.hop = null; p.x = h.tx; p.y = h.ty; frogLand(p); }
  } else if (dir >= 0) {
    frogStartHop(p, dir);
  } else {
    frogRide(p);
  }
  frogHazards(p);
}

function frogStartHop(p, dir) {
  p.dir = dir;
  const row = Math.round(p.y / T);
  const nrow = row + FROG_DY[dir];
  let nx = p.x + FROG_DX[dir] * T;
  if (nrow < 0 || nrow >= L.h) return;
  const targetLane = L.lanes[nrow];
  const landRow = !(targetLane && targetLane.carry);
  if (landRow) nx = Math.round(nx / T) * T;
  nx = clamp(nx, 0, (L.w - 1) * T);
  if (FROG.blocking.has(frogTile(Math.round(nx / T), nrow))) { p.bump = 6; tone(140, 0.06, 'square', 0.03); return; }
  const lane = L.lanes[row];
  const drift = lane && lane.carry && dir % 2 === 1 ? lane.dir * lane.speed : 0;
  p.hop = { fx: p.x, fy: p.y, tx: nx, ty: nrow * T, t: 0, n: 8, drift };
  tone(420 + (dir === 0 ? 80 : 0), 0.06, 'square', 0.03, 140);
}

function frogRide(p) {
  const row = Math.round(p.y / T);
  const lane = L.lanes[row];
  if (lane && lane.carry) {
    const it = frogItemUnder(lane, p.x + 8);
    if (!it) return frogDrown(p);
    p.x += lane.dir * lane.speed;
    if (p.x < -8 || p.x > (L.w - 1) * T + 8) return frogDrown(p);
  }
}

function frogLand(p) {
  const row = Math.round(p.y / T), col = Math.round(p.x / T);
  const lane = L.lanes[row];
  if (lane && lane.carry) {
    if (!frogItemUnder(lane, p.x + 8)) return frogDrown(p);
  } else if (FROG.deadly.has(frogTile(col, row))) {
    return frogDrown(p);
  }
  if (frogTile(col, row) === 'H') {
    L.done = 1;
    say(p, L.def.winSay, 200);
    return;
  }
  for (const f of L.flags) {
    if (f.row === row && !f.active) {
      f.active = true;
      L.checkpoint = { x: col * T, y: row * T };
      p.hearts = Math.max(p.hearts, 3);
      SFX.flag();
      floatText(p.x + 8, p.y - 2, 'Flagget til topps!', '#ffd0d0');
    }
  }
  for (const tr of L.triggers) {
    if (!tr.fired && row <= tr.row) {
      tr.fired = true;
      if (tr.say) say(p, tr.say); else caption(tr.text);
    }
  }
}

function frogHazards(p) {
  if (p.inv > 0) return;
  const row = Math.round(p.y / T);
  const lane = L.lanes[row];
  if (!lane || lane.carry) return;
  for (const it of lane.items) {
    const w = lane.kind === 'swarm' ? 14 : 10;
    if (p.x + 12 > it.x + 1 && p.x + 4 < it.x + w - 1) {
      loseHeart(p);
      SFX.hurt();
      if (p.hearts <= 0) { frogRespawn(p, '«Uff…»'); return; }
      p.inv = 90;
      say(p, lane.kind === 'swarm' ? '«Myggen beit hissig!»' : '«Au!»', 70);
      return;
    }
  }
}

function frogDrown(p) {
  SFX.splash();
  for (let i = 0; i < 12; i++) {
    L.particles.push({ x: p.x + 8, y: p.y + 8, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, life: 25, c: '#cfe6f6', s: 2 });
  }
  loseHeart(p);
  frogRespawn(p, '«Plask!»');
}

function frogRespawn(p, text) {
  if (p.hearts <= 0) { p.hearts = 3; caption('Prøv igjen fra siste flagg!', 150); }
  Object.assign(p, { x: L.checkpoint.x, y: L.checkpoint.y, hop: null, inv: 60 });
  if (text) say(p, text, 80);
}

function frogNpcs(p) {
  for (const e of L.ents) {
    if (e.cool > 0) e.cool--;
    if (e.bubble && --e.bubble.t <= 0) e.bubble = null;
    if (!e.bubble && e.cool <= 0 && Math.abs(p.x - e.x) < 56 && Math.abs(p.y - e.y) < 40) {
      say(e, e.quotes[e.qi++ % e.quotes.length]);
      e.cool = e.bubble.t + 200;
    }
  }
}

// ---------- drawing ----------
function frogRenderTiles(Lf) {
  const c = document.createElement('canvas');
  c.width = Lf.w * T;
  c.height = Lf.h * T;
  const t = c.getContext('2d');
  const at = (col, row) => (row < 0 || row >= Lf.h || col < 0 || col >= Lf.w) ? null : Lf.rows[row][col];
  const land = ch => ch && ch !== 'w';
  for (let row = 0; row < Lf.h; row++) {
    for (let col = 0; col < Lf.w; col++) {
      const ch = Lf.rows[row][col], x = col * T, y = row * T;
      const n = i => hash(col * 7 + i, row * 13 + i);
      const grass = () => {
        R(x, y, T, T, '#6ea043', t);
        for (let i = 0; i < 5; i++) R(x + Math.floor(n(i) * 15), y + Math.floor(n(i + 9) * 15), 1, 1, i % 2 ? '#8cc05a' : '#5a8a36', t);
      };
      const bog = () => {
        R(x, y, T, T, '#a8a060', t);
        for (let i = 0; i < 4; i++) R(x + Math.floor(n(i) * 14), y + Math.floor(n(i + 5) * 14), 2, 2, '#8a8a48', t);
        if (n(20) > 0.5) R(x + Math.floor(n(21) * 14), y + Math.floor(n(22) * 14), 1, 1, '#f4f4ea', t);
      };
      switch (ch) {
        case 'g': grass(); break;
        case 'f': bog(); break;
        case 's':
          R(x, y, T, T, '#cdbb8a', t);
          for (let i = 0; i < 4; i++) R(x + Math.floor(n(i) * 15), y + Math.floor(n(i + 3) * 15), 1, 1, '#a89a70', t);
          break;
        case 'd':
          R(x, y, T, T, '#8a5a32', t);
          for (let i = 0; i < 4; i++) R(x + i * 4, y, 1, T, '#5e3a1e', t);
          break;
        case 'w': R(x, y, T, T, '#3f7fb0', t); break;
        case 'b':
          bog();
          blob(x + 8, y + 8, 6, '#3d5a4a', t);
          blob(x + 8, y + 8, 5, '#2e5a78', t);
          break;
        case 'T':
          grass();
          blob(x + 9, y + 9, 7, 'rgba(0,0,0,0.25)', t);
          blob(x + 8, y + 8, 7, n(30) > 0.5 ? '#2f5a3a' : '#4e8a3c', t);
          blob(x + 6, y + 6, 3, n(30) > 0.5 ? '#3f7a4a' : '#6aae52', t);
          break;
        case 'r':
          grass();
          blob(x + 8, y + 9, 6, '#62666d', t);
          blob(x + 8, y + 8, 6, '#8b8f96', t);
          blob(x + 6, y + 6, 2, '#b0b4ba', t);
          break;
        case 'n':
          R(x, y, T, T, '#3d3a38', t);
          R(x, y + 7, T, 2, '#55504c', t);
          break;
        case 'm':
          R(x, y, T, T, '#a8322a', t);
          R(x, y + 7, T, 2, '#7a2420', t);
          if (col % 2) R(x + 5, y + 2, 1, 4, '#7a2420', t);
          break;
        case 'H':
          R(x, y, T, T, '#5d8a3a', t);
          R(x, y + 7, T, 2, '#3a5a24', t);
          for (let i = 0; i < 4; i++) R(x + Math.floor(n(i) * 15), y + Math.floor(n(i + 4) * 15), 1, 1, '#86b05a', t);
          break;
      }
      // Shoreline highlight where water meets land.
      if (ch === 'w') {
        if (land(at(col, row - 1))) R(x, y, T, 2, '#8fc0e0', t);
        if (land(at(col, row + 1))) R(x, y + T - 2, T, 2, '#8fc0e0', t);
      }
    }
  }
  // Chimney on the cabin, door marker.
  for (let row = 0; row < Lf.h; row++) {
    const cols = [...Lf.rows[row]].map((ch, i) => ch === 'H' ? i : -1).filter(i => i >= 0);
    if (cols.length && row === 0) R(cols[cols.length - 1] * T + 6, row * T + 2, 5, 5, '#6d6a66', t);
  }
  return c;
}

function frogDrawCarrier(lane, it, x, y) {
  const len = lane.len;
  if (lane.kind === 'log') {
    R(x, y + 3, len, 10, '#6a3e20');
    R(x, y + 3, len, 3, '#9a643a');
    for (let i = 6; i < len - 4; i += 9) R(x + i, y + 7, 4, 1, '#4e2c14');
    R(x, y + 3, 3, 10, '#c8a070'); R(x + 1, y + 6, 1, 4, '#8a6440');
    R(x + len - 3, y + 3, 3, 10, '#c8a070'); R(x + len - 2, y + 6, 1, 4, '#8a6440');
    return;
  }
  // Boats, bow pointing the way they travel.
  const big = lane.kind === 'bigboat';
  const hx = lane.dir > 0 ? x + 2 : x + 9, hw = len - 11;
  R(hx, y + 1, hw, 14, '#5e3a1e');
  R(hx + 1, y + 2, hw - 2, 12, '#8e5a32');
  R(hx + 3, y + 4, hw - 5, 8, '#b07a48');
  for (let j = 0; j < 9; j++) {
    const h = Math.max(2, Math.round(14 - j * 1.5));
    const bx = lane.dir > 0 ? hx + hw + j : hx - 1 - j;
    R(bx, y + 8 - h / 2, 1, h, '#5e3a1e');
    if (h > 3) R(bx, y + 9 - h / 2, 1, h - 2, '#8e5a32');
  }
  for (let sx2 = x + 12; sx2 < x + len - 10; sx2 += big ? 16 : 12) R(sx2, y + 4, 2, 8, '#6a3e20');
  if (big) {
    // The luggage, stacked in the middle of Morten's boat.
    R(x + len / 2 - 8, y + 5, 7, 6, '#4a6f8f');
    R(x + len / 2, y + 4, 6, 7, '#a8322a');
    R(x + len / 2 + 7, y + 6, 5, 5, '#d8c890');
  }
  if (it.rider) {
    const spr = frogSprites().npcs[it.rider];
    if (spr) {
      const rx = lane.dir > 0 ? x + 6 : x + len - 22;
      frogDrawFigure(spr[0], rx + 8, y + 8, lane.dir > 0 ? 1 : 3);
      if (!big) {
        const oar = Math.sin(L.t * 0.2 + it.ph) * 3;
        R(rx + 6 + oar, y - 3, 2, 5, '#c8a878');
        R(rx + 6 - oar, y + 14, 2, 5, '#c8a878');
      }
    }
  }
}

function frogDrawFigure(img, cx, cy, dir, lift = 0) {
  g.save();
  g.translate(Math.round(cx), Math.round(cy - lift));
  g.rotate(dir * Math.PI / 2);
  g.drawImage(img, -8, -8);
  g.restore();
}

function frogDrawHazard(lane, it, x, y) {
  if (lane.kind === 'swarm') {
    blob(x + 7, y + 9, 6, 'rgba(0,0,0,0.12)');
    for (let i = 0; i < 12; i++) {
      R(x + 7 + Math.sin(L.t * 0.31 + i * 1.3 + it.ph) * 6, y + 8 + Math.cos(L.t * 0.27 + i * 1.7) * 5, 1, 1, '#1b1a22');
    }
  } else if (lane.kind === 'lemen') {
    const head = lane.dir > 0 ? x + 7 : x;
    R(x, y + 5, 10, 6, '#d9a84a');
    R(head, y + 5, 3, 6, '#3a2a20');
    R(x + 3, y + 6, 4, 2, '#3a2a20');
    const leg = Math.floor(L.t / 4) % 2;
    R(x + 1 + leg, y + 11, 1, 1, '#3a2a20'); R(x + 7 - leg, y + 11, 1, 1, '#3a2a20');
    R(x + 1 + leg, y + 4, 1, 1, '#3a2a20'); R(x + 7 - leg, y + 4, 1, 1, '#3a2a20');
  }
}

function frogDraw() {
  const cy = Math.round(L.camY);
  R(0, 0, VW, VH, '#2a3a2a');
  g.drawImage(L.tileCanvas, 0, cy, VW, VH, 0, 0, VW, VH);
  // Water sparkle.
  const r0 = Math.floor(cy / T), r1 = Math.min(L.h, r0 + 13);
  for (let row = r0; row < r1; row++) {
    for (let col = 0; col < L.w; col++) {
      if (L.rows[row][col] !== 'w') continue;
      const k = hash(col, row * 3 + Math.floor((L.t + col * 7) / 24));
      if (k > 0.8) R(col * T + Math.floor(k * 10), row * T + 6 + (col % 3) * 3 - cy, 4, 1, '#8fc0e0');
    }
  }
  // Carriers on water rows, then the player, then land hazards.
  for (const [row, lane] of Object.entries(L.lanes)) {
    const y = row * T - cy;
    if (y < -T || y > VH) continue;
    if (lane.carry) for (const it of lane.items) frogDrawCarrier(lane, it, Math.round(it.x), y);
  }
  for (const f of L.flags) {
    const x = f.col * T, y = f.row * T - cy;
    R(x + 7, y - 6, 2, 16, '#d8d0c0');
    drawNorFlag(x + 9, y - 6 + (f.active ? 0 : 7), true, L.t * 0.15);
  }
  const spr = frogSprites();
  for (const e of L.ents) frogDrawFigure(spr.npcs[e.id][0], e.x + 8, e.y + 8 - cy, e.dir);
  const p = L.player;
  if (!(p.inv > 0 && Math.floor(p.inv / 4) % 2)) {
    const lift = p.hop ? Math.sin(Math.PI * p.hop.t / p.hop.n) * 4 : 0;
    if (lift) blob(p.x + 8, p.y + 10 - cy, 4, 'rgba(0,0,0,0.25)');
    const set = spr.players[game.charKey];
    const bx = p.bump ? FROG_DX[p.dir] * (p.bump % 2) : 0, by = p.bump ? FROG_DY[p.dir] * (p.bump % 2) : 0;
    frogDrawFigure(set[p.hop ? 1 : 0], p.x + 8 + bx, p.y + 8 - cy + by, p.dir, lift);
  }
  for (const [row, lane] of Object.entries(L.lanes)) {
    const y = row * T - cy;
    if (y < -T || y > VH) continue;
    if (!lane.carry) for (const it of lane.items) frogDrawHazard(lane, it, Math.round(it.x), y);
  }
  for (const q of L.particles) R(q.x, q.y - cy, q.s, q.s, q.c);
  // Late-evening glow and the mosquitoes that always follow you.
  g.fillStyle = 'rgba(255,150,80,0.10)';
  g.fillRect(0, 0, VW, VH);
  for (let i = 0; i < 5; i++) {
    const a = L.t * 0.11 * (1 + i * 0.17) + i * 2;
    R(p.x + 8 + Math.cos(a) * (10 + i * 2), p.y + 6 + Math.sin(a * 1.3) * 8 - cy, 1, 1, '#1b1a22');
  }
}
