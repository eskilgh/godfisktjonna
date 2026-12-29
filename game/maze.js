'use strict';
// Chapter 8 (Molter og Renselskaret): a maze seen from above.
// Pick cloudberries growing on the ground, reach Renselskaret and catch the big
// trout, then race the dusk back to the boat before it gets completely dark.

const MAZE_BLOCK = new Set(['T', 'r', 'w']);

// Recursive-backtracker maze on a grid of 2x2-tile rooms with 1-tile walls,
// plus a few extra openings so the way back has alternatives.
function mazeGenerate(cw, ch, seed) {
  const rand = rng(seed);
  const W = cw * 3 + 1, H = ch * 3 + 1;
  const grid = Array.from({ length: H }, () => Array(W).fill('T'));
  const room = (cx, cy) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) grid[cy * 3 + 1 + y][cx * 3 + 1 + x] = '.'; };
  const carve = (cx, cy, nx, ny) => {
    if (nx !== cx) { const x = Math.max(cx, nx) * 3; for (let y = 0; y < 2; y++) grid[cy * 3 + 1 + y][x] = '.'; }
    else { const y = Math.max(cy, ny) * 3; for (let x = 0; x < 2; x++) grid[y][cx * 3 + 1 + x] = '.'; }
  };
  const seen = Array.from({ length: ch }, () => Array(cw).fill(false));
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const stack = [[0, ch - 1]];
  seen[ch - 1][0] = true;
  room(0, ch - 1);
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = dirs.map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !seen[y][x]);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny] = options[Math.floor(rand() * options.length)];
    seen[ny][nx] = true;
    room(nx, ny);
    carve(cx, cy, nx, ny);
    stack.push([nx, ny]);
  }
  for (let k = 0; k < Math.round(cw * ch * 0.1); k++) {
    const cx = Math.floor(rand() * cw), cy = Math.floor(rand() * ch);
    const [dx, dy] = dirs[Math.floor(rand() * 4)];
    if (cx + dx >= 0 && cy + dy >= 0 && cx + dx < cw && cy + dy < ch) carve(cx, cy, cx + dx, cy + dy);
  }
  // Floor and wall variety.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] === '.') grid[y][x] = hash(x * 3, y * 5) > 0.55 ? 'f' : 'g';
    else if (hash(x * 7, y * 11) > 0.82) grid[y][x] = 'r';
  }
  return grid;
}

function mazeCellsByDegree(grid, cw, ch) {
  const out = [];
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    const x = cx * 3 + 1, y = cy * 3 + 1;
    const openSides = [grid[y][x - 1], grid[y][x + 2], grid[y - 1][x], grid[y + 2][x]].filter(c => c && !MAZE_BLOCK.has(c)).length;
    out.push({ cx, cy, openSides });
  }
  return out;
}

// Walking distance (in tiles) between two tile positions.
function mazeDistance(grid, a, b) {
  const H = grid.length, W = grid[0].length;
  const dist = Array.from({ length: H }, () => Array(W).fill(-1));
  const q = [a];
  dist[a[1]][a[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (x === b[0] && y === b[1]) return dist[y][x];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || dist[ny][nx] >= 0 || MAZE_BLOCK.has(grid[ny][nx])) continue;
      dist[ny][nx] = dist[y][x] + 1;
      q.push([nx, ny]);
    }
  }
  return 999;
}

MODES.maze = {
  load(def, index) {
    const cfg = def.maze;
    const grid = mazeGenerate(cfg.cw, cfg.ch, cfg.seed);
    const W = grid[0].length, H = grid.length;
    // Start: the boat at Gollomvatnet (bottom-left). End: Renselskaret (top-right).
    const startCell = { cx: 0, cy: cfg.ch - 1 }, endCell = { cx: cfg.cw - 1, cy: 0 };
    for (let y = startCell.cy * 3 + 1; y < startCell.cy * 3 + 3; y++) grid[y][0] = 'w';
    for (let y = 0; y < H; y++) if (y > startCell.cy * 3) grid[y][0] = 'w';
    for (let x = 0; x < 4; x++) grid[H - 1][x] = 'w';
    for (let y = 0; y < 4; y++) grid[y][W - 1] = 'w';
    for (let x = W - 4; x < W; x++) grid[0][x] = 'w';
    const rows = grid.map(r => r.join(''));
    const rand = rng(cfg.seed * 31 + 7);
    // Cloudberries grow on the ground: dead ends first, then other rooms.
    const cells = mazeCellsByDegree(grid, cfg.cw, cfg.ch)
      .filter(c => !(c.cx === startCell.cx && c.cy === startCell.cy) && !(c.cx === endCell.cx && c.cy === endCell.cy))
      .sort((a, b) => a.openSides - b.openSides || rand() - 0.5);
    const molter = cells.slice(0, cfg.molter).map(c => ({
      x: (c.cx * 3 + 1 + Math.floor(rand() * 2)) * T + 3 + Math.floor(rand() * 4),
      y: (c.cy * 3 + 1 + Math.floor(rand() * 2)) * T + 3 + Math.floor(rand() * 4),
      taken: false, ph: rand() * 6,
    }));
    const sx0 = (startCell.cx * 3 + 1) * T + 10, sy0 = (startCell.cy * 3 + 1) * T + 10;
    const back = mazeDistance(grid, [endCell.cx * 3 + 1, endCell.cy * 3 + 1], [startCell.cx * 3 + 1, startCell.cy * 3 + 1]);
    const Lm = {
      mode: 'maze', def, index, theme: def.theme, w: W, h: H, rows, t: 0,
      counts: {}, particles: [], floats: [], caption: null, done: 0, camX: 0, camY: 0, fade: null,
      molter, startCell, endCell, phase: 'pick', timer: 0,
      // Time to walk back at full speed, plus a fair margin.
      timerMax: Math.round(back * T / 1.25 * 1.8 + 10 * 60),
      player: { x: sx0, y: sy0, w: 12, h: 12, dir: 0, walkT: 0, hearts: 3, inv: 0, bubble: null },
      froydis: { x: sx0 - 10, y: sy0 + 6, w: 12, h: 12, dir: 0, walkT: 0, bubble: null },
      trail: [],
      ents: [],
      boat: { x: 0, y: (startCell.cy * 3 + 1) * T + 4 },
    };
    Lm.ents = [Lm.froydis];
    Lm.tileCanvas = frogRenderTiles(Lm);
    frogSprites();
    Lm.camX = clamp(sx0 - VW / 2, -touchOverlap / S, W * T - VW);
    Lm.camY = clamp(sy0 - VH / 2, 0, H * T - VH);
    return Lm;
  },

  update() {
    L.t++;
    const p = L.player, fr = L.froydis;
    if (L.done) {
      for (const e of [p, fr]) if (e.bubble && --e.bubble.t <= 0) e.bubble = null;
      updateParticles();
      if (++L.done > 250) startOutro();
      return;
    }
    if (L.cut > 0) L.cut--;
    if (L.nagT > 0) L.nagT--;
    else mazeMove(p);
    mazeFollow(fr);
    mazePick(p);
    if (L.later && --L.later.t <= 0) { say(L.later.who, L.later.text, L.later.frames); L.later = null; }
    mazeProgress(p, fr);
    for (const e of [p, fr]) if (e.bubble && --e.bubble.t <= 0) e.bubble = null;
    tickCaption();
    updateParticles();
    // The boat (start and finish) is in the bottom-left corner: where the D-pad
    // overlaps the picture, the view may go past the edge, out over the lake.
    const mx = touchOverlap / S;
    L.camX += (clamp(p.x + 6 - VW / 2, -mx, L.w * T - VW + mx) - L.camX) * 0.15;
    L.camY += (clamp(p.y + 6 - VH / 2, 0, L.h * T - VH) - L.camY) * 0.15;
  },

  draw() { mazeDraw(); },

  drawText() {
    const cx = L.camX, cy = L.camY;
    drawEntityBubbles([L.froydis, L.player], cx, cy);
    for (const f of L.floats) {
      font(5 * S);
      sx.globalAlpha = Math.min(1, f.t / 20);
      sx.textAlign = 'center';
      sx.fillStyle = '#1b1a22';
      sx.fillText(f.text, (f.x - cx) * S + S * 0.5, (f.y - cy) * S + S * 0.5);
      sx.fillStyle = f.color;
      sx.fillText(f.text, (f.x - cx) * S, (f.y - cy) * S);
      sx.globalAlpha = 1;
      sx.textAlign = 'left';
    }
    drawHUD();
    if (L.phase === 'return' && !L.done) {
      const secs = Math.max(0, Math.ceil(L.timer / 60));
      const txt = `Mørkt om ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      const low = secs <= 15;
      font((low ? 7 : 6) * S, 'bold');
      sx.textAlign = 'center';
      sx.lineWidth = Math.max(2, S);
      sx.strokeStyle = 'rgba(10,10,20,0.9)';
      sx.strokeText(txt, screen.width / 2, 14 * S);
      sx.fillStyle = low ? (Math.floor(L.t / 15) % 2 ? '#ff6a5a' : '#ffd0c8') : '#ffe14a';
      sx.fillText(txt, screen.width / 2, 14 * S);
      font(4.4 * S, 'bold');
      sx.fillStyle = '#e8e4d8';
      sx.strokeText('Finn tilbake til båten!', screen.width / 2, 21 * S);
      sx.fillText('Finn tilbake til båten!', screen.width / 2, 21 * S);
      sx.textAlign = 'left';
    }
    if (L.caption) drawCaption();
  },
};

function mazeSolid(px, py) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  if (tx < 0 || ty < 0 || tx >= L.w || ty >= L.h) return true;
  return MAZE_BLOCK.has(L.rows[ty][tx]);
}

function mazeBlocked(x, y, w, h) {
  return mazeSolid(x, y) || mazeSolid(x + w - 0.01, y) || mazeSolid(x, y + h - 0.01) || mazeSolid(x + w - 0.01, y + h - 0.01);
}

function mazeMove(p) {
  if (p.inv > 0) p.inv--;
  const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const dy = (keys.down ? 1 : 0) - (keys.jump ? 1 : 0);
  const speed = 1.25 * (dx && dy ? 0.75 : 1);
  if (dx || dy) {
    p.dir = dy < 0 ? 0 : dy > 0 ? 2 : dx > 0 ? 1 : 3;
    if (dx && Math.abs(dx) > 0 && !dy) p.dir = dx > 0 ? 1 : 3;
    p.walkT++;
  }
  // Move each axis separately and slide around corners.
  if (dx) {
    const nx = p.x + dx * speed;
    if (!mazeBlocked(nx, p.y, p.w, p.h)) p.x = nx;
    else for (const nudge of [-1, 1]) if (!mazeBlocked(nx, p.y + nudge * 2, p.w, p.h) && !dy) { p.y += nudge; break; }
  }
  if (dy) {
    const ny = p.y + dy * speed;
    if (!mazeBlocked(p.x, ny, p.w, p.h)) p.y = ny;
    else for (const nudge of [-1, 1]) if (!mazeBlocked(p.x + nudge * 2, ny, p.w, p.h) && !dx) { p.x += nudge; break; }
  }
  if (dx || dy) L.trail.push({ x: p.x, y: p.y, dir: p.dir });
  if (L.trail.length > 40) L.trail.shift();
}

// Frøydis walks a few steps behind, along the same path.
function mazeFollow(fr) {
  const target = L.trail.length > 14 ? L.trail[L.trail.length - 14] : null;
  if (!target) return;
  if (Math.hypot(target.x - fr.x, target.y - fr.y) > 0.5) fr.walkT++;
  fr.x += (target.x - fr.x) * 0.5;
  fr.y += (target.y - fr.y) * 0.5;
  fr.dir = target.dir;
}

function mazePick(p) {
  for (const m of L.molter) {
    if (m.taken || Math.abs(m.x + 3 - (p.x + 6)) > 9 || Math.abs(m.y + 3 - (p.y + 6)) > 9) continue;
    m.taken = true;
    L.counts.molte = (L.counts.molte || 0) + 1;
    SFX.pick();
    floatText(m.x + 3, m.y - 2, '+1', '#ffe9a0');
    for (let i = 0; i < 6; i++) L.particles.push({ x: m.x + 3, y: m.y + 3, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, life: 20, c: '#f6c35a', s: 1 });
    if (L.counts.molte === 1) {
      // Ingjald starts the sentence, Frøydis finishes it.
      say(p, '«Det finnes to slags mennesker; de som synes det er morsomt å plukke bær …»', 170);
      L.later = { t: 110, who: L.froydis, text: '«… og de som ikke kan fordra det!»', frames: 160 };
    }
    if (L.counts.molte === (L.def.req.molte || 8)) say(L.froydis, '«Nå har vi nok molter!»');
  }
}

function mazeInCell(p, cell) {
  const cx = Math.floor((p.x + 6) / T), cy = Math.floor((p.y + 6) / T);
  return cx >= cell.cx * 3 && cx <= cell.cx * 3 + 3 && cy >= cell.cy * 3 && cy <= cell.cy * 3 + 3;
}

function mazeProgress(p, fr) {
  if (L.phase === 'pick' && mazeInCell(p, L.endCell)) {
    L.phase = 'fishing';
    L.cut = 150;
    p.dir = 1;
    caption('Renselskaret: flott beliggenhet over tregrensa, skikkelig høyfjellsfølelse.', 200);
    say(p, '«Etter få kast fikk jeg en ørret på rundt et kilo, ekstra rød i kjøttet!»', 140);
    L.counts.storfisk = 1;
    SFX.pick();
    floatText(p.x + 6, p.y - 6, 'Storørret!', '#ffe9a0');
  }
  if (L.phase === 'fishing' && L.cut <= 0) {
    L.phase = 'return';
    L.timer = L.timerMax;
    caption('Men vi glemte å passe tida, og det begynte å mørkne på hjemturen.', 260);
    say(fr, '«Vi glemte å passe tida! Vi må finne båten før det blir mørkt!»', 200);
    tone(330, 0.4, 'triangle', 0.05, -120);
    tone(220, 0.6, 'triangle', 0.05, -80, 0.35);
  }
  if (L.phase === 'return') {
    L.timer--;
    if (L.timer === 15 * 60) say(fr, '«Hvor er båten?»', 120);
    if (L.timer <= 0) {
      // Too dark: try again from Renselskaret.
      loseHeart(p);
      if (p.hearts <= 0) p.hearts = 3;
      SFX.hurt();
      Object.assign(p, { x: (L.endCell.cx * 3 + 1) * T + 2, y: (L.endCell.cy * 3 + 1) * T + 2 });
      Object.assign(fr, { x: p.x - 8, y: p.y + 6 });
      L.trail = [];
      L.timer = L.timerMax;
      caption('Det ble for mørkt å finne veien. Vi prøver igjen fra Renselskaret!', 220, true);
      say(p, '«Uff, så mørkt…»', 100);
    }
  }
  // Back at the boat.
  if (mazeInCell(p, L.startCell) && L.phase !== 'pick' && L.phase !== 'fishing') {
    const missing = reqMissing();
    if (missing.length) {
      // Once, then again a while after it fades (not every frame: that restarts the bubble and its blip).
      if (!fr.bubble && !(L.nagT > 0)) { say(fr, L.def.reqMsg || '«Vi mangler noe…»', 150); L.nagT = 400; }
    } else {
      L.done = 1;
      say(p, L.def.winSay, 200);
    }
  } else if (L.phase === 'pick' && mazeInCell(p, L.startCell) && L.t > 120 && !fr.bubble && L.t % 400 === 0) {
    say(fr, '«Renselskaret ligger der oppe, langt inne!»', 150);
  }
}

// ---------- drawing ----------
function mazeDarkness() {
  if (L.phase !== 'return' && !L.done) return { alpha: 0.18, radius: 90 };
  const left = L.done ? Math.max(0.2, L.timer / L.timerMax) : clamp(L.timer / L.timerMax, 0, 1);
  // Night falls fast at first, and by the end it is close to pitch black with
  // only a small circle of light around us.
  const dark = 1 - left * left;
  return { alpha: 0.55 + dark * 0.43, radius: 16 + (1 - dark) * 54 };
}

function mazeDraw() {
  const cx = Math.round(L.camX), cy = Math.round(L.camY);
  R(0, 0, VW, VH, '#3f7fb0');   // Gollomvatnet beyond the map's edge
  g.drawImage(L.tileCanvas, cx, cy, VW, VH, 0, 0, VW, VH);
  // The boat at the start, on Gollomvatnet.
  const bx = L.boat.x - cx, by = L.boat.y - cy;
  R(bx + 1, by, 14, 26, '#5e3a1e'); R(bx + 2, by + 1, 12, 24, '#8e5a32'); R(bx + 4, by + 3, 8, 20, '#b07a48');
  R(bx + 4, by + 9, 8, 2, '#6a3e20'); R(bx + 4, by + 16, 8, 2, '#6a3e20');
  // Cloudberries on the ground.
  for (const m of L.molter) {
    if (m.taken) continue;
    const x = m.x - cx, y = m.y - cy;
    if (x < -8 || y < -8 || x > VW || y > VH) continue;
    R(x - 2, y + 1, 3, 2, '#4f8a3a'); R(x + 5, y + 2, 3, 2, '#4f8a3a'); R(x + 1, y + 5, 3, 2, '#3e7030');
    blob(x + 3, y + 3, 2, '#e89a2e');
    R(x + 2, y + 2, 1, 1, '#f6d07a');
    if (Math.sin(L.t * 0.08 + m.ph) > 0.8) R(x + 4, y + 1, 1, 1, '#fff6d0');
  }
  const spr = frogSprites();
  const fr = L.froydis, p = L.player;
  frogDrawFigure(spr.npcs.froydis[Math.floor(fr.walkT / 8) % 2], fr.x + 6 - cx, fr.y + 6 - cy, fr.dir);
  frogDrawFigure(spr.players[game.charKey][Math.floor(p.walkT / 8) % 2], p.x + 6 - cx, p.y + 6 - cy, p.dir);
  for (const q of L.particles) R(q.x - cx, q.y - cy, q.s, q.s, q.c);
  // Dusk turning to night, with a shrinking circle of light around us.
  const { alpha, radius } = mazeDarkness();
  dg.globalCompositeOperation = 'source-over';
  dg.clearRect(0, 0, VW, VH);
  dg.fillStyle = `rgba(8,10,30,${alpha})`;
  dg.fillRect(0, 0, VW, VH);
  dg.globalCompositeOperation = 'destination-out';
  const lx = p.x + 6 - cx, ly = p.y + 6 - cy;
  const gr = dg.createRadialGradient(lx, ly, 0, lx, ly, radius);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.8)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  dg.fillStyle = gr;
  dg.fillRect(lx - radius, ly - radius, radius * 2, radius * 2);
  g.drawImage(darkCanvas, 0, 0);
}
