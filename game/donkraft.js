'use strict';
// Chapter 4 "Donkraften": once the jack is picked up, Ingjald and Eirik become
// one player character carrying the donkraft between them. Carrying drains
// stamina (HUD meter); when it runs out they must stop for a rest.
// Hooks are attached to the level def so levels.js stays data-only.
// Debug: ?stamina=0.2 starts carrying with that stamina, &stamlock pins it,
// &walk=right|left holds that direction key (for screenshots with &ff=N).

(() => {
  const DONK = LEVELS.find(l => l.id === 'donkraften');
  if (!DONK) return;

  const REST_QUOTE = '«Vi tok flere hvilepauser underveis.»';
  const PAIR_W = 31;           // collision width of the pair (single boy: 10)
  const GAP = 22;              // x distance between the two boy sprites
  const DRAIN_WALK = 1 / 600;  // full -> empty in 10 s of walking
  const DRAIN_AIR = 1 / 600;
  const DRAIN_STAND = 1 / 4000;
  const JUMP_COST = 0.04;
  const IDLE_DELAY = 70;       // frames standing still before stamina refills
  const REFILL_IDLE = 1 / 220; // ~3.7 s from empty to full
  const REST_FRAMES = 150;     // forced rest, 2.5 s
  const SWEAT = ['#bfe6ff', '#8fd0ff', '#e6f6ff'];

  const lock = () => params.has('stamlock') ? +params.get('stamina') : null;

  // Mute the zero-velocity "jump" the engine still performs while resting.
  const sfxJump = SFX.jump;
  SFX.jump = (...a) => {
    const d = L && L.def === DONK && L.player && L.player.dk;
    if (d && d.rest > 0) return;
    return sfxJump(...a);
  };

  function boxHitsSolid(p) {
    const l = Math.floor(p.x / T), r = Math.floor((p.x + p.w - 0.01) / T);
    const t = Math.floor(p.y / T), b = Math.floor((p.y + p.h - 0.01) / T);
    for (let ty = t; ty <= b; ty++) for (let tx = l; tx <= r; tx++) if (isSolid(tx, ty)) return true;
    return false;
  }

  function join(L, p) {
    p.dk = { stam: 1, rest: 0, idle: 0, wasJump: false, restFace: 1, flags: [], sweat: 0 };
    p.w = PAIR_W;
    for (let i = 0; i < 20 && boxHitsSolid(p); i++) p.x -= 1;
    const eirik = L.ents.find(e => e.type === 'npc' && e.id === 'eirik');
    if (eirik) {
      eirik.dead = true;
      puff(eirik.x + 6, eirik.y + 20, '#e8e0cc', 8, 1);
    }
    puff(p.x + p.w - 6, p.y + p.h - 2, '#e8e0cc', 8, 1);
    return p.dk;
  }

  DONK.setup = L => {
    if (!params.has('stamina')) return;
    if (params.has('walk')) keys[params.get('walk') === 'left' ? 'left' : 'right'] = true;
    const p = L.player;
    p.carry = 'donkraft';
    L.counts.donkraft = 1;
    L.ents = L.ents.filter(e => !(e.type === 'item' && e.kind === 'donkraft'));
    join(L, p).stam = clamp(+params.get('stamina') || 0, 0, 1);
  };

  function emitSweat(L, p, n) {
    for (let i = 0; i < n; i++) {
      const hc = p.x - 3 + 8 + (Math.random() < 0.5 ? 0 : GAP);
      const side = Math.random() < 0.5 ? -1 : 1;
      L.particles.push({
        x: hc + side * (3 + Math.random() * 3), y: p.y + Math.random() * 5,
        vx: side * (0.35 + Math.random() * 0.6) - p.vx * 0.25, vy: -(0.6 + Math.random() * 0.9),
        life: 22 + Math.random() * 14, c: SWEAT[Math.floor(Math.random() * SWEAT.length)],
        s: Math.random() < 0.25 ? 2 : 1, grav: 0.12,
      });
    }
  }

  DONK.onUpdate = L => {
    const p = L.player;
    if (p.carry !== 'donkraft') return;
    const d = p.dk || join(L, p);
    if (L.done) { p.speedMul = 1; p.jumpMul = 1; d.rest = 0; return; }

    if (d.rest > 0) {
      d.rest--;
      d.stam = Math.min(1, d.stam + 1 / REST_FRAMES);
      p.vx = 0; p.speedMul = 0; p.jumpMul = 0;
      p.jbuf = 0; p.coyote = 0; p.jumping = false;
      p.face = d.restFace;
      p.inv = Math.max(p.inv, 2); // no cheap hits while they can't move (too short to blink)
      d.wasJump = false;
      if (d.rest === 0) {
        d.stam = 1;
        p.speedMul = 1; p.jumpMul = 1;
        floatText(p.x + p.w / 2, p.y - 6, 'Videre!', '#c8f0a0');
      }
    } else {
      const moving = Math.abs(p.vx) > 0.2;
      // Checkpoint flags give no free stamina: the only way to recover is to stand still.
      if (!p.onGround) {
        d.stam -= DRAIN_AIR;
        d.idle = 0;
      } else if (moving) {
        d.stam -= DRAIN_WALK;
        d.idle = 0;
      } else if (++d.idle > IDLE_DELAY) {
        d.stam += REFILL_IDLE;
      } else {
        d.stam -= DRAIN_STAND;
      }
      if (p.jumping && !d.wasJump) d.stam -= JUMP_COST;
      d.wasJump = p.jumping;
      d.stam = clamp(d.stam, 0, 1);
      if (lock() != null) d.stam = lock();

      if (d.stam <= 0 && p.onGround) {
        d.rest = REST_FRAMES;
        d.restFace = p.face;
        d.idle = 0;
        p.vx = 0; p.speedMul = 0; p.jumpMul = 0; p.jbuf = 0; p.coyote = 0;
        say(p, REST_QUOTE, REST_FRAMES + 20);
        puff(p.x + p.w / 2, p.y + p.h, '#d8d0c0', 6, 0.8);
        emitSweat(L, p, 6);
      } else {
        // Tired legs: below half stamina the pair slows down and jumps lower.
        const t = Math.min(1, d.stam / 0.5);
        p.speedMul = 0.6 + 0.4 * t;
        p.jumpMul = 0.86 + 0.14 * t;
      }
    }

    // Sweat flies off their heads more and more often as stamina drops.
    const rate = d.stam < 0.8 ? Math.pow((0.8 - d.stam) / 0.8, 1.3) * 0.32 : 0;
    if (Math.random() < rate) emitSweat(L, p, 1);
  };

  // ---------- drawing ----------
  const flushCache = new Map();
  function flushedSet(def) {
    if (flushCache.has(def)) return flushCache.get(def);
    const fl = { S: '#f39a84', s: '#d8705e' };
    const build = legs => gridToCanvas(buildRows(def, legs).map(r => r.join('')), def.pal, (ch, x, y) =>
      y < 14 && fl[ch] ? fl[ch] : def.stripes && y >= 14 && y < 20 && (ch === 'W' || ch === 'w') ? def.stripes[y % 2] : null);
    const set = { idle: build(LEGS_IDLE), stride: build(LEGS_STRIDE) };
    flushCache.set(def, set);
    return set;
  }

  // Draws a 16x24 human; `pant` shifts the upper body 1 px down (heavy breathing).
  function drawHuman(img, x, y, flip, pant) {
    if (!pant) { drawSprite(img, x, y, flip); return; }
    x = Math.round(x); y = Math.round(y);
    g.save();
    if (flip) { g.translate(x + img.width, y); g.scale(-1, 1); } else g.translate(x, y);
    g.drawImage(img, 0, 21, 16, 3, 0, 21, 16, 3);
    g.drawImage(img, 0, 0, 16, 21, 0, 1, 16, 21);
    g.restore();
  }

  function drawBoy(set, body, x, y, flip, pant, flush) {
    const img = humanFrame(set, body);
    drawHuman(img, x, y, flip, pant);
    if (flush > 0) {
      const fs = flushedSet(set.def);
      g.globalAlpha = flush;
      drawHuman(img === set.idle ? fs.idle : fs.stride, x, y, flip, pant);
      g.globalAlpha = 1;
    }
  }

  DONK.drawPlayer = (L, p, cx, cy) => {
    if (p.inv > 0 && Math.floor(p.inv / 4) % 2) return;
    const mine = SPR.players[game.charKey][L.theme.winter ? 'winter' : 'normal'];
    const flip = p.face < 0;
    const d = p.dk;
    if (!d) {
      drawSprite(humanFrame(mine, p), p.x - 3 - cx, p.y - 2 - cy, flip);
      return;
    }
    const resting = d.rest > 0;
    const vx = resting ? 0 : p.vx;
    const moving = p.onGround && Math.abs(vx) > 0.2;
    const setDown = p.onGround && !moving && (resting || d.idle > IDLE_DELAY);
    const x0 = p.x - 3 - cx, x1 = x0 + GAP, y = p.y - 2 - cy;
    const flush = clamp((0.4 - d.stam) / 0.3, 0, 1) * 0.9;
    const panting = p.onGround && !moving && (resting || d.stam < 0.3);
    const beat = Math.floor(L.t / 14) % 2;

    // The jack hangs between them, its base plate held at hand height;
    // it bobs with their steps and rests on the ground during breaks.
    const bob = moving ? Math.floor(p.walkT / 7) % 2 : 0;
    const jy = p.y + 8 - cy + (setDown ? 3 : bob) + (p.onGround ? 0 : -1);
    drawSprite(SPR.items.donkraft, x0 + 13, jy, flip);

    // Ingjald keeps the left side and Eirik the right; both face the way they walk.
    drawBoy(mine, { onGround: p.onGround, vx, walkT: p.walkT }, x0, y, flip, panting && beat === 0, flush);
    drawBoy(SPR.npcs.eirik, { onGround: p.onGround, vx, walkT: p.walkT + 7 }, x1, y, flip, panting && beat === 1, flush);
  };

  // ---------- HUD ----------
  DONK.onDrawText = L => {
    const p = L.player, d = p.dk;
    if (!d || L.done) return;
    const s = d.stam;
    const x = 5 * S, y = 17 * S;
    font(4.4 * S);
    sx.textAlign = 'left';
    sx.textBaseline = 'middle';
    const label = 'Krefter';
    sx.fillStyle = 'rgba(20,22,30,0.6)';
    sx.fillText(label, x + S * 0.5, y + 2.5 * S + S * 0.5);
    sx.fillStyle = '#ffffff';
    sx.fillText(label, x, y + 2.5 * S);
    const bx = Math.round(x + sx.measureText(label).width + 3 * S), by = Math.round(y);
    const bw = 46 * S, bh = 5 * S;
    sx.fillStyle = '#1b1a22';
    sx.fillRect(bx - S, by - S, bw + 2 * S, bh + 2 * S);
    sx.fillStyle = '#3a3440';
    sx.fillRect(bx, by, bw, bh);
    const low = s < 0.25;
    const col = d.rest > 0 ? '#8fd0ff' : s > 0.5 ? '#7cd65a' : low ? '#e8553e' : '#f2c94c';
    const hi = d.rest > 0 ? '#d4f0ff' : s > 0.5 ? '#b4f08c' : low ? '#ff9a80' : '#ffe58a';
    const fw = Math.round(bw * s / S) * S;
    if (!(low && d.rest <= 0 && Math.floor(L.t / 8) % 2)) {
      sx.fillStyle = col;
      sx.fillRect(bx, by, fw, bh);
      sx.fillStyle = hi;
      sx.fillRect(bx, by, fw, S);
    }
    sx.fillStyle = '#1b1a22';
    for (let i = 1; i < 4; i++) sx.fillRect(bx + Math.round(bw * i / 4 / S) * S, by, S, bh);
    if (d.rest > 0) {
      font(4.2 * S, 'italic', 'Georgia, serif');
      const tx = bx + bw + 4 * S, ty = y + 2.5 * S;
      sx.fillStyle = 'rgba(20,22,30,0.75)';
      sx.fillText('hvilepause …', tx + S * 0.5, ty + S * 0.5);
      sx.fillStyle = '#ffffff';
      sx.fillText('hvilepause …', tx, ty);
    }
    sx.textBaseline = 'alphabetic';
  };
})();
