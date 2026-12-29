'use strict';
// Fishing mini-game for chapter 3 (Godfisktjønna).
// «I Godfisktjønna ... kasta vi fra land med slukstanga.» Ingjald stands on
// the bergknaus, so high up that he can see when the fish bites.
//
// Controls: hold ▲/space to charge the cast, release to cast. Hold ▲ to reel
// the sluk in, let go to let it sink (▼ sinks faster). When a fish bites,
// press ▲. While fighting, hold ▲ to reel and let go when the fish pulls.

const FISH = {
  SURF: 110,          // water surface (low-res y)
  BOTTOM: 172,        // lake bottom
  PX: 40, PY: 68,     // player sprite top-left (feet at y 92)
  HX: 51, HY: 83,     // hands / reel
  ROD: 30,            // rod length
  BITE_WINDOW: 48,    // frames to strike after a bite
  MAX_FISH: 6,
};

// Right edge of the rock (bergknaus) at height y.
function fishRockRight(y) {
  if (y < 92) return 0;
  if (y < FISH.SURF) return 58 + (y - 92);
  return 76 + (y - FISH.SURF) * 0.3;
}

// Weight → drawn size: a 150 g trout is a bit smaller than the sprite, a kilo fish twice the size.
const fishScale = grams => clamp(0.7 + grams / 1000 * 0.85, 0.8, 2.4);
const fishKg = g => (g / 1000).toFixed(1).replace('.', ',') + ' kg';

function fishSpawn(F, anywhere) {
  const canBig = F.caught >= 2 && !F.fish.some(f => f.big);
  const r = Math.random();
  // 25 % small (150–300 g), 37 % medium (400–750 g), 30 % large (0,8–1,3 kg),
  // 8 % kilosørret (1,4–2,0 kg): about 5 fish to fill the barrel with 3 kg.
  const big = canBig && r > 0.92;
  const grams = big ? 1400 + Math.round(Math.random() * 60) * 10
    : r < 0.25 ? 150 + Math.round(Math.random() * 15) * 10
    : r < 0.62 ? 400 + Math.round(Math.random() * 35) * 10
    : 800 + Math.round(Math.random() * 50) * 10;
  const y = big ? 150 + Math.random() * 18 : 120 + Math.random() * 46;
  const x = anywhere ? 110 + Math.random() * 200 : 330;
  const dir = anywhere ? (Math.random() < 0.5 ? -1 : 1) : -1;
  F.fish.push({
    x, y, ty: y, dir, vx: dir * (0.2 + Math.random() * 0.25), big, t: Math.floor(Math.random() * 100),
    grams,
    state: 'swim', cool: anywhere ? 60 : 0, chaseT: 0,
  });
}

function fishMouth(f) {
  const half = 6 * fishScale(f.grams);
  return { x: f.x + f.dir * half, y: f.y };
}

const fishHeld = () => keys.jump || keys.ok;
const fishPressed = () => pressed.has('jump') || pressed.has('ok');

function fishSay(id, text, frames) {
  const e = id === 'player' ? L.player : L.ents.find(n => n.id === id);
  if (e) say(e, text, frames);
}

MODES.fishing = {
  load(def, index) {
    const cfg = def.fishing || {};
    const Lf = {
      mode: 'fishing', def, index, theme: def.theme, w: VW / T, h: VH / T,
      t: 0, counts: { vekt: 0 }, particles: [], floats: [], caption: null, done: 0,
      camX: 0, camY: 0, fade: null, rain: [], snow: [],
      // The goal is a total weight in grams (3 kg ≈ 6 trout).
      goal: cfg.goalGrams || (def.req && def.req.vekt) || 3000,
      bg: makeBackground(def.theme, index + 1),
      player: { x: FISH.PX + 3, y: FISH.PY + 2, w: 10, h: 22, hearts: 3, bubble: null },
      ents: [
        { type: 'npc', id: 'eirik', x: 8, y: FISH.PY + 2, w: 12, h: 22, bubble: null },
        { type: 'npc', id: 'far', x: 0, y: 0, w: 12, h: 22, bubble: null },
      ],
      F: {
        state: 'wait', st: 0, power: 0, pdir: 1, rodA: -0.85, bend: 0,
        lure: null, fly: null, fishOn: null, landing: null,
        tension: 0, overT: 0, slackT: 0, surge: 0, warn: 0, surgeCool: 0,
        fish: [], history: [], said: {}, inBarrel: 0, caught: 0,
        boatX: 230, boatDir: 1,
      },
    };
    const saved = L;
    L = Lf;
    for (let i = 0; i < FISH.MAX_FISH; i++) fishSpawn(Lf.F, true);
    L = saved;
    Lf.caption = { text: 'En gang kasta jeg fra en bergknaus på andre sida av vannet. Da stod jeg så høyt at jeg kunne se når fisken beit på.', t: 330, max: 330 };
    return Lf;
  },

  update() {
    L.t++;
    const F = L.F, p = L.player;
    for (const e of [...L.ents, p]) if (e.bubble && --e.bubble.t <= 0) e.bubble = null;
    if (L.caption && --L.caption.t <= 0) L.caption = null;
    fishUpdateBoat(F);
    fishUpdateRod(F);
    fishUpdateFish(F);
    updateParticles();
    if (L.done && ++L.done > 250) startOutro();
  },

  draw() { fishDraw(); },
  drawText() { fishDrawText(); },
};

// ---------- update ----------
function fishUpdateBoat(F) {
  F.boatX += F.boatDir * 0.08;
  if (F.boatX > 262) F.boatDir = -1;
  if (F.boatX < 196) F.boatDir = 1;
  const far = L.ents[1];
  far.x = F.boatX + 26;
  far.y = FISH.SURF - 24 + Math.round(Math.sin(L.t * 0.05));
}

function fishSetState(F, s) { F.state = s; F.st = 0; }

function fishEndCast(F, caught) {
  F.history.push(caught);
  const last = F.history.slice(-4);
  if (caught && !F.said.tre && last.length >= 3 && last.filter(Boolean).length >= 3) {
    F.said.tre = true;
    fishSay('player', '«Tre fisk på fire kast!»', 170);
  }
}

function fishTip(F) {
  // Walk along the (possibly bent) rod and return its tip.
  let x = FISH.HX, y = FISH.HY;
  for (let i = 0; i < FISH.ROD; i++) {
    const a = F.rodA + F.bend * (i / FISH.ROD) ** 2;
    x += Math.cos(a); y += Math.sin(a);
  }
  return { x, y };
}

function fishUpdateRod(F) {
  F.st++;
  const lure = F.lure;
  let rodTarget = -0.85, bendTarget = 0;
  switch (F.state) {
    case 'wait':
      if (F.st > 20 && !L.done) fishSetState(F, 'ready');
      break;
    case 'ready':
      if (!L.done && fishPressed()) {
        fishSetState(F, 'charge');
        F.power = 0; F.pdir = 1;
      }
      break;
    case 'charge':
      F.power += F.pdir * 0.022;
      if (F.power >= 1) { F.power = 1; F.pdir = -1; }
      if (F.power <= 0) { F.power = 0; F.pdir = 1; }
      rodTarget = -0.85 - F.power * 1.25;
      if (!fishHeld()) {
        const tip = fishTip(F);
        const tx = 96 + F.power * 212;
        F.fly = { x0: tip.x, y0: tip.y, x1: tx, y1: FISH.SURF + 1, dur: 26 + F.power * 18, arc: 26 + F.power * 30 };
        F.lure = { x: tip.x, y: tip.y, moving: true };
        F.rodA = -0.35;
        fishSetState(F, 'fly');
        tone(700, 0.18, 'triangle', 0.035, -500);
      }
      break;
    case 'fly': {
      const f = F.fly, k = Math.min(1, F.st / f.dur);
      lure.x = f.x0 + (f.x1 - f.x0) * k;
      lure.y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * f.arc;
      rodTarget = -0.45;
      if (k >= 1) {
        SFX.splash();
        puff(lure.x, FISH.SURF, L.theme.water2, 10, 1.2);
        fishSetState(F, 'water');
      }
      break;
    }
    case 'water': {
      const reel = fishHeld();
      if (reel) {
        lure.x -= 0.85;
        lure.y = Math.max(FISH.SURF + 2, lure.y - 0.3);
        lure.moving = true;
        if (L.t % 8 === 0) tone(1400, 0.02, 'square', 0.012);
      } else {
        const sink = keys.down ? 0.7 : 0.18;
        lure.moving = lure.y < FISH.BOTTOM - 3;
        lure.y = Math.min(FISH.BOTTOM - 3, lure.y + sink);
      }
      bendTarget = 0.15;
      if (lure.x <= fishRockRight(lure.y) + 3) {
        // Sluk back at the rock: an empty cast.
        F.lure = null;
        fishEndCast(F, false);
        fishSetState(F, 'ready');
      }
      break;
    }
    case 'bite': {
      const f = F.fishOn;
      bendTarget = 0.35 + (Math.floor(F.st / 4) % 2) * 0.35;
      const m = fishMouth(f);
      lure.x = m.x; lure.y = m.y;
      if (fishPressed()) {
        fishSetState(F, 'fight');
        f.state = 'hooked';
        Object.assign(F, { tension: 0.45, overT: 0, slackT: 0, surge: 0, warn: 0, surgeCool: 50 + Math.random() * 40 });
        tone(330, 0.12, 'square', 0.05, 200);
        floatText(f.x, f.y - 8, 'Fast!', '#ffe9a0');
      } else if (F.st > FISH.BITE_WINDOW) {
        f.state = 'flee'; f.chaseT = 0; f.dir = 1; f.vx = 1.4;
        F.fishOn = null;
        floatText(lure.x, FISH.SURF - 6, 'For seint!', '#ffd0d0');
        fishSetState(F, 'water');
      }
      break;
    }
    case 'fight':
      fishFight(F);
      rodTarget = -0.85 + F.tension * 0.4;
      bendTarget = 0.3 + F.tension * 1.1;
      break;
    case 'land': {
      const d = F.landing;
      d.k = Math.min(1, F.st / 55);
      const k = d.k, u = 1 - k;
      // Bezier from the water's edge, over Ingjald's head, into the åtting.
      d.x = u * u * d.x0 + 2 * u * k * 70 + k * k * 31;
      d.y = u * u * d.y0 + 2 * u * k * 20 + k * k * 74;
      rodTarget = -1.1 - k * 0.5;
      if (k >= 1) fishLanded(F);
      break;
    }
    case 'lost':
      if (F.st > 50) fishSetState(F, 'ready');
      break;
  }
  F.rodA += (rodTarget - F.rodA) * (F.state === 'charge' ? 0.5 : 0.18);
  F.bend += (bendTarget - F.bend) * 0.25;
}

function fishFight(F) {
  const f = F.fishOn;
  // The fish tires the longer it is hooked, fastest while it runs; heavy fish
  // last longer. A worn-out fish pulls with only a quarter of its strength.
  f.tire = Math.min(1, (f.tire || 0) + (F.surge > 0 ? 0.0032 : 0.0011) / (0.6 + f.grams / 1000 * 0.55));
  const fresh = 1 - 0.75 * f.tire;
  const pow = (0.8 + Math.min(1.2, f.grams / 1000 * 0.7)) * fresh;
  if (f.tire > 0.8 && !F.saidTired) { F.saidTired = true; fishSay('eirik', '«Nå er den sliten – sveiv den inn!»', 120); }
  if (F.surge > 0) {
    if (--F.surge === 0) F.surgeCool = (60 + Math.random() * 90) / pow;
  } else if (F.warn > 0) {
    if (--F.warn === 0) { F.surge = Math.round((30 + Math.random() * 35 * pow) * fresh); tone(160, 0.2, 'sawtooth', 0.03 * fresh, -40); }
  } else if (--F.surgeCool <= 0) {
    F.warn = 16;
  }
  const reel = fishHeld(), surging = F.surge > 0;
  const target = reel ? 0.5 + (surging ? 0.72 * pow : 0.08 * pow) : (surging ? 0.38 * pow : 0.04);
  F.tension += (target - F.tension) * 0.045;
  if (surging) {
    f.x += (reel ? 0.12 : 0.35) * fresh;
    f.y = Math.min(FISH.BOTTOM - 4, f.y + 0.15);
    f.dir = 1;
    if (L.t % 10 === 0) puff(f.x, f.y, 'rgba(220,240,255,0.7)', 2, 0.6);
  } else {
    if (reel) f.x -= clamp(0.75 - f.grams / 3500, 0.4, 0.72) * (1 + f.tire * 0.6);
    else f.x += 0.05;
    f.dir = -1;
    const ty = FISH.SURF + 5 + clamp((f.x - 80) / 230, 0, 1) * 40;
    f.y += (ty - f.y) * 0.02;
  }
  f.x = Math.min(f.x, 312);
  if (reel && !surging && L.t % 6 === 0) tone(1200, 0.02, 'square', 0.01);
  const m = fishMouth(f);
  F.lure.x = m.x; F.lure.y = m.y;

  F.overT = F.tension >= 1 ? F.overT + 1 : 0;
  F.slackT = F.tension < 0.15 ? F.slackT + 1 : Math.max(0, F.slackT - 2);
  if (F.overT > 6) {
    // Snap! The fish swims off with the sluk.
    SFX.hurt();
    f.state = 'flee'; f.vx = 1.6; f.dir = 1; f.chaseT = 0;
    F.fishOn = null; F.lure = null;
    fishEndCast(F, false);
    fishSetState(F, 'lost');
    const p = L.player;
    loseHeart(p);
    say(p, '«Snøret røk!»', 100);
    if (p.hearts <= 0) {
      p.hearts = 3;
      fishSay('eirik', '«Du kan få låne sluken min!»', 140);
    }
    return;
  }
  if (F.slackT > 150) {
    f.state = 'flee'; f.vx = 1.4; f.dir = 1; f.chaseT = 0;
    F.fishOn = null;
    say(L.player, '«Den slapp!»', 90);
    fishSetState(F, 'water');
    return;
  }
  if (f.x <= fishRockRight(f.y) + 8) {
    F.fish.splice(F.fish.indexOf(f), 1);
    F.fishOn = null; F.lure = null;
    F.landing = { x0: f.x, y0: f.y, x: f.x, y: f.y, k: 0, big: f.big, grams: f.grams };
    SFX.splash();
    puff(f.x, FISH.SURF, L.theme.water2, 12, 1.5);
    const w = f.grams >= 1000 ? fishKg(f.grams) : f.grams + ' g';
    floatText(FISH.PX + 8, FISH.PY - 4, w, f.grams >= 700 ? '#ffd27a' : '#ffffff');
    fishSetState(F, 'land');
  }
}

function fishLanded(F) {
  const d = F.landing;
  F.landing = null;
  F.caught++;
  L.counts.vekt = (L.counts.vekt || 0) + d.grams;
  F.inBarrel++;
  SFX.pick();
  floatText(31, 64, '+' + fishKg(d.grams), '#ffe9a0');
  puff(31, 74, '#fff3b0', 8, 1);
  fishEndCast(F, true);
  const n = F.caught, left = L.goal - L.counts.vekt;
  if (left <= 0) {
    L.done = 1;
    say(L.player, L.def.winSay || '«Rakfisk!»', 200);
    fishSetState(F, 'wait');
    return;
  }
  if (d.big) fishSay('player', '«En kilosørret! Den blir gravørret!»', 170);
  else if (n === 1) fishSay('eirik', '«Feite fesken må i dunken og bli liggan flak på flak.»', 200);
  else if (n === 2) fishSay('far', '«Fisken må ikke komme i nærheten av jord!»', 190);
  else if (n === 4) fishSay('far', '«Salt og litt sukker, og en rund flat stein oppå.»', 190);
  else if (n === 3) fishSay('eirik', '«Ikke så effektivt som garnfiske, men mye morsommere!»', 200);
  else if (left <= 600 && !F.toldAlmost) { F.toldAlmost = true; fishSay('eirik', '«Én til, så er åttingen full!»', 150); }
  fishSetState(F, 'ready');
}

function fishUpdateFish(F) {
  const lure = F.lure;
  const lureIn = F.state === 'water' && lure;
  const chasing = F.fish.some(f => f.state === 'chase');
  for (const f of F.fish) {
    f.t++;
    if (f.cool > 0) f.cool--;
    const minX = fishRockRight(f.y) + 12;
    switch (f.state) {
      case 'swim': {
        if (Math.random() < 0.004 || f.x < minX || f.x > 312) {
          const dir = f.x < minX ? 1 : f.x > 312 ? -1 : -f.dir;
          f.dir = dir; f.vx = dir * (0.2 + Math.random() * 0.25);
        }
        if (Math.random() < 0.006) f.ty = f.big ? 150 + Math.random() * 18 : 120 + Math.random() * 46;
        f.x += f.vx;
        f.y += (f.ty - f.y) * 0.01;
        if (lureIn && !chasing && f.cool <= 0) {
          const dx = lure.x - f.x, dy = lure.y - f.y;
          if (Math.abs(dx) < 64 && Math.abs(dy) < 30) {
            const chance = (lure.moving ? 0.025 : 0.006) * (f.big ? 0.6 : 1);
            if (Math.random() < chance) { f.state = 'chase'; f.chaseT = 0; }
          }
        }
        break;
      }
      case 'chase': {
        if (!lureIn) { f.state = 'swim'; f.cool = 40; break; }
        const m = fishMouth(f);
        const dx = lure.x - m.x, dy = lure.y - m.y, d = Math.hypot(dx, dy);
        if (d < 3) {
          f.state = 'bite';
          F.fishOn = f;
          fishSetState(F, 'bite');
          L.player.bubble = null;   // the big «!» goes where his bubble would be
          tone(900, 0.08, 'square', 0.04); tone(1200, 0.08, 'square', 0.04, 0, 0.08);
          break;
        }
        const sp = f.big ? 0.95 : 1.15;
        if (Math.abs(dx) > 2) f.dir = Math.sign(dx);
        f.x += dx / d * sp;
        f.y += dy / d * sp;
        if (++f.chaseT > 260) { f.state = 'swim'; f.cool = 150; }
        break;
      }
      case 'flee':
        f.x += f.vx;
        if (++f.chaseT > 70) { f.state = 'swim'; f.cool = 220; f.vx = 0.3; }
        break;
    }
  }
  // Fish that fled past the edge leave; new ones swim in.
  F.fish = F.fish.filter(f => f.x < 340 || f.state === 'hooked' || f.state === 'bite');
  if (F.fish.length < FISH.MAX_FISH && L.t % 80 === 0) fishSpawn(F, false);
}

// ---------- drawing ----------
function fishLine(x0, y0, x1, y1, sag, cAir, cWater) {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) + sag));
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag;
  let lx = null, ly = null;
  for (let i = 0; i <= n; i++) {
    const k = i / n, u = 1 - k;
    const x = Math.round(u * u * x0 + 2 * u * k * mx + k * k * x1);
    const y = Math.round(u * u * y0 + 2 * u * k * my + k * k * y1);
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    R(x, y, 1, 1, y > FISH.SURF ? cWater : cAir);
  }
}

function fishDrawRod(F) {
  let x = FISH.HX, y = FISH.HY;
  for (let i = 0; i < FISH.ROD; i++) {
    const a = F.rodA + F.bend * (i / FISH.ROD) ** 2;
    x += Math.cos(a); y += Math.sin(a);
    R(x, y, 1, 1, i < 7 ? '#5a3a1e' : i > FISH.ROD - 3 ? '#d83a2a' : '#d8c07a');
  }
  R(FISH.HX - 1, FISH.HY, 3, 2, '#8a8e96');
  R(FISH.HX, FISH.HY + 1, 1, 1, '#4a4e56');
  return { x, y };
}

function fishDrawSprite(img, x, y, flip, scale = 1) {
  const w = img.width * scale, h = img.height * scale;
  x = Math.round(x - w / 2); y = Math.round(y - h / 2);
  g.save();
  g.translate(flip ? x + w : x, y);
  g.scale(flip ? -scale : scale, scale);
  g.drawImage(img, 0, 0);
  g.restore();
}

function fishDrawWater() {
  const th = L.theme, S0 = FISH.SURF;
  const grad = g.createLinearGradient(0, S0, 0, VH);
  grad.addColorStop(0, th.water);
  grad.addColorStop(1, '#173a5c');
  g.fillStyle = grad;
  g.fillRect(0, S0, VW, VH - S0);
  // Soft light shafts.
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 71 + L.t * 0.1) % 360) - 20;
    for (let y = S0; y < VH; y += 2) g.fillRect(Math.round(bx + (y - S0) * 0.35), y, 10, 2);
  }
  // Bottom: gravel, stones and swaying weeds.
  for (let x = 0; x < VW; x++) {
    const top = FISH.BOTTOM + Math.round(Math.sin(x * 0.09) * 1.5 + hash(x, 3) * 1.5);
    R(x, top, 1, VH - top, x % 7 === 0 ? '#4a4838' : '#5e5a44');
  }
  for (let i = 0; i < 9; i++) {
    const sx0 = 100 + Math.floor(hash(i, 9) * 210);
    blob(sx0, FISH.BOTTOM + 3, 2 + Math.floor(hash(i, 4) * 3), '#6a6e72');
  }
  for (let i = 0; i < 12; i++) {
    const wx = 96 + Math.floor(hash(i, 7) * 220), h = 6 + Math.floor(hash(i, 8) * 12);
    for (let k = 0; k < h; k++) {
      const sway = Math.round(Math.sin(L.t * 0.03 + i + k * 0.25) * k * 0.15);
      R(wx + sway, FISH.BOTTOM + 1 - k, 1, 1, k % 3 ? '#3e6a3a' : '#4e7e44');
    }
  }
}

function fishDrawRock(F) {
  const th = L.theme;
  for (let y = 92; y < VH; y++) {
    const r = Math.round(fishRockRight(y));
    R(0, y, r, 1, th.stone);
    R(r - 1, y, 1, 1, th.stone3);
  }
  for (let i = 0; i < 40; i++) {
    const y = 96 + Math.floor(hash(i, 21) * 82), r = fishRockRight(y);
    R(Math.floor(hash(i, 22) * (r - 6)), y, 4, 1, hash(i, 23) > 0.5 ? th.stone2 : th.stone3);
  }
  // Heather and grass on top of the knaus.
  R(0, 92, 59, 3, th.top);
  R(0, 92, 59, 1, th.top2);
  for (let i = 0; i < 18; i++) R(Math.floor(hash(i, 31) * 58), 91, 1, 1, th.top2);
}

function fishDraw() {
  const F = L.F, th = L.theme;
  // Shift the backdrop up so the far shore's spruces meet the water line.
  L.camY = 100;
  drawBackground();
  L.camY = 0;

  fishDrawWater();
  fishDrawRock(F);

  // Underwater: fish, sluk, line.
  for (const f of F.fish) {
    let y = f.y;
    if (f.state === 'hooked' || f.state === 'bite') y += Math.round(Math.sin(L.t * 0.9));
    fishDrawSprite(SPR.items.fisk, f.x, y, f.dir > 0, fishScale(f.grams));
  }
  const lure = F.lure;
  if (lure && lure.y > FISH.SURF) {
    const glint = Math.floor(L.t / 5) % 2 && lure.moving;
    R(lure.x - 1, lure.y - 1, 3, 2, glint ? '#ffffff' : '#c8ccd2');
    R(lure.x + 1, lure.y, 1, 1, '#d83a2a');
  }
  const tip = fishTip(F);
  if (lure && F.state !== 'fly') {
    const sag = F.state === 'fight' ? (1 - F.tension) * 14 : F.state === 'bite' ? 3 : 10;
    fishLine(tip.x, tip.y, lure.x, lure.y, sag, 'rgba(240,244,248,0.85)', 'rgba(210,225,240,0.45)');
  }
  // Depth tint over everything below the surface.
  const dg2 = g.createLinearGradient(0, FISH.SURF, 0, VH);
  dg2.addColorStop(0, 'rgba(30,70,110,0.05)');
  dg2.addColorStop(1, 'rgba(14,34,60,0.5)');
  g.fillStyle = dg2;
  g.fillRect(0, FISH.SURF, VW, VH - FISH.SURF);
  // Surface waves.
  for (let x = Math.round(fishRockRight(FISH.SURF)); x < VW; x++) {
    const off = Math.round(Math.sin((x + L.t * 0.6) / 7) * 1.2);
    R(x, FISH.SURF + off - 1, 1, 2 - off, th.water);
    R(x, FISH.SURF + off - 1, 1, 1, th.water2);
  }

  // Far in the rowboat, dorging with his own line.
  const bx = Math.round(F.boatX), bb = FISH.SURF + 3 + Math.round(Math.sin(L.t * 0.05));
  const far = L.ents[1];
  drawSprite(SPR.npcs.far.idle, far.x - 2, bb - 26, true);
  for (let i = 0; i < 14; i++) R(far.x + 8 + i, bb - 12 - Math.round(i * 0.7), 1, 1, '#d8c07a');
  fishLine(far.x + 22, bb - 22, far.x + 44, FISH.SURF + 12, 5, 'rgba(240,244,248,0.6)', 'rgba(210,225,240,0.3)');
  DECOR.rowboat(bx, bb);

  // The shore: åtting, Eirik, Ingjald.
  DECOR.atting(24, 92);
  for (let i = 0; i < Math.min(F.inBarrel, 4); i++) R(26 + i * 3, 72 - (i % 2), 2, 2, '#7d9a6a');
  drawSprite(SPR.npcs.eirik.idle, 6, FISH.PY, false);
  drawSprite(SPR.players[game.charKey].normal.idle, FISH.PX, FISH.PY, false);
  const rt = fishDrawRod(F);
  if (lure && F.state === 'fly') fishLine(rt.x, rt.y, lure.x, lure.y, 4, 'rgba(240,244,248,0.85)', 'rgba(240,244,248,0.85)');
  if (lure && lure.y <= FISH.SURF) R(lure.x - 1, lure.y - 1, 3, 2, '#e0e4e8');

  // Fish flying into the åtting.
  if (F.landing) {
    const d = F.landing;
    fishDrawSprite(SPR.items.fisk, d.x, d.y, false, fishScale(d.grams));
    fishLine(rt.x, rt.y, d.x - 6 * fishScale(d.grams), d.y, 2, 'rgba(240,244,248,0.85)', 'rgba(240,244,248,0.85)');
  }

  // Aim marker on the water while charging.
  if (F.state === 'charge') {
    const ax = Math.round(96 + F.power * 212);
    tri(ax, FISH.SURF - 7, 4, 3, '#ffe14a');
    R(ax - 1, FISH.SURF - 3, 3, 1, '#ffe14a');
    R(FISH.PX - 2, FISH.PY - 9, 22, 5, '#1b1a22');
    R(FISH.PX - 1, FISH.PY - 8, Math.round(20 * F.power), 3, F.power > 0.8 ? '#f6b23a' : '#8ef08e');
  }

  for (const q of L.particles) R(q.x, q.y, q.s, q.s, q.c);
}

function fishDrawText() {
  const F = L.F;
  drawLevelText();
  if (L.done) return;
  // Bite: a big jumping "!" over Ingjald.
  if (F.state === 'bite' && Math.floor(F.st / 6) % 3 !== 2) {
    font(14 * S);
    sx.textAlign = 'center';
    sx.fillStyle = '#1b1a22';
    sx.fillText('!', (FISH.PX + 8) * S + S, (FISH.PY - 6) * S + S);
    sx.fillStyle = '#ffe14a';
    sx.fillText('!', (FISH.PX + 8) * S, (FISH.PY - 6) * S);
  }
  // Line tension meter while fighting a fish.
  if (F.state === 'fight') {
    const w = 90 * S, h = 5 * S, x = (screen.width - w) / 2, y = 30 * S;
    sx.fillStyle = 'rgba(20,22,30,0.8)';
    sx.fillRect(x - S, y - S, w + 2 * S, h + 2 * S);
    sx.fillStyle = '#7a7e88'; sx.fillRect(x, y, w * 0.15, h);
    sx.fillStyle = '#5cb85c'; sx.fillRect(x + w * 0.15, y, w * 0.65, h);
    sx.fillStyle = '#e8b830'; sx.fillRect(x + w * 0.8, y, w * 0.12, h);
    sx.fillStyle = '#d8402a'; sx.fillRect(x + w * 0.92, y, w * 0.08, h);
    const mx = x + w * clamp(F.tension, 0, 1);
    sx.fillStyle = '#ffffff';
    sx.fillRect(mx - S, y - 2 * S, 2 * S, h + 4 * S);
    font(4.4 * S);
    sx.textAlign = 'right';
    sx.fillStyle = 'rgba(20,22,30,0.75)';
    sx.fillText('Snøre', x - 3 * S + S * 0.5, y + h);
    sx.fillStyle = '#ffffff';
    sx.fillText('Snøre', x - 3 * S, y + h - S * 0.5);
    sx.textAlign = 'left';
    // The hooked fish's strength, in a small bar right under it.
    const f = F.fishOn;
    if (f) {
      const sc = fishScale(f.grams), left = 1 - (f.tire || 0);
      const bw = Math.max(14, 12 * sc) * S, bh = 2 * S;
      const bx = clamp(f.x * S - bw / 2, 2 * S, screen.width - bw - 2 * S);
      const by = Math.min((f.y + 3.5 * sc + 3) * S, screen.height - bh - 2 * S);
      sx.fillStyle = 'rgba(20,22,30,0.8)';
      sx.fillRect(bx - S, by - S, bw + 2 * S, bh + 2 * S);
      sx.fillStyle = left > 0.5 ? '#6ab0e8' : left > 0.2 ? '#9ac8e8' : '#d8e8f0';
      sx.fillRect(bx, by, bw * left, bh);
    }
    const warn = F.warn > 0 || F.surge > 0 ? 'Fisken drar – slipp!' : F.slackT > 50 ? 'Slakt snøre – sveiv!' : '';
    if (warn && Math.floor(L.t / 8) % 2 === 0) {
      sx.fillStyle = F.slackT > 50 && !F.surge ? '#ffe14a' : '#ff8a70';
      sx.fillText(warn, x + w + 4 * S, y + h - S * 0.5);
    }
  }
  const up = byInput('▲', 'A');
  const hints = {
    ready: byInput('Hold ▲ / mellomrom – slipp for å kaste', 'Hold A – slipp for å kaste'),
    charge: 'Slipp for å kaste!',
    water: `Hold ${up} for å sveive inn sluken  ·  slipp for å la den synke  ·  ▼ synk fortere`,
    bite: `NÅ! Trykk ${up}!`,
    fight: `Hold ${up} for å sveive  ·  slipp når fisken drar`,
  };
  const hint = hints[F.state];
  if (hint) {
    font((F.state === 'bite' ? 6.5 : 4.6) * S);
    sx.textAlign = 'center';
    // Under the HUD while a story caption occupies the bottom of the screen.
    const y = L.caption ? (F.state === 'fight' ? 54 : 27) * S : screen.height - 5 * S;
    sx.fillStyle = 'rgba(20,22,30,0.7)';
    sx.fillText(hint, screen.width / 2 + S * 0.6, y + S * 0.6);
    sx.fillStyle = F.state === 'bite' ? '#ffe14a' : '#f3ead2';
    sx.fillText(hint, screen.width / 2, y);
    sx.textAlign = 'left';
  }
}
