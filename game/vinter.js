'use strict';
// Chapter 9 (Fimbulvinter 1964): race the fox to the ptarmigan snares.
// «Det er viktig å ikke vente for lenge, da kunne de risikere at reven stakk av med fangsten.»

(function () {
  const VIN = LEVELS.find(l => l.id === 'vinter');
  if (!VIN) return;
  const REFILL = 600;        // frames before an emptied snare catches a new bird
  const TRIGGER = 210;       // px: how close you get before the fox sets off
  const AHEAD = 190;         // px: the fox starts this far beyond the snare

  function groundAt(x) {
    const tx = Math.floor(x / T);
    for (let ty = 0; ty < L.h; ty++) {
      const c = tileAt(tx, ty);
      if (SLOPES.has(c)) return slopeSurface(c, tx, ty, x);
      if (SOLID.has(c)) return ty * T;
    }
    return null;
  }

  VIN.setup = L => {
    // One snare per ptarmigan item, remembering where to refill it.
    L.snares = L.ents.filter(e => e.type === 'item' && e.kind === 'rype')
      .map(e => ({ item: e, tx: e.tx, ty: e.ty, fox: null, refill: 0, raced: false }));
    L.foxes = [];
  };

  VIN.onPickup = (L, e) => {
    const sn = L.snares.find(s => s.item === e);
    if (!sn) return;
    sn.item = null;
    if (sn.fox && !sn.fox.carry) {
      sn.fox.mode = 'flee';
      say(sn.fox, '«…»', 50);
      if (!L.toldBeat) { L.toldBeat = true; say(L.player, '«Rakk det før reven!»', 90); }
    }
  };

  VIN.onUpdate = L => {
    const p = L.player;
    for (const sn of L.snares) {
      // Emptied snares catch a new bird after a while.
      if (!sn.item && sn.refill > 0 && --sn.refill === 0) {
        sn.item = spawn({ type: 'item', kind: 'rype', tx: sn.tx, ty: sn.ty });
        L.ents.push(sn.item);
        sn.raced = false;
        puff(sn.item.x + 6, sn.item.y + 6, '#f4f4f6', 8, 1);
      }
      if (!sn.item || sn.fox || sn.raced || L.done) continue;
      const d = sn.item.x - p.x;
      if (Math.abs(d) > TRIGGER || Math.abs(sn.item.y - p.y) > 80) continue;
      // The fox sets off from beyond the snare, timed so a player who goes
      // straight for the bird gets there first.
      sn.raced = true;
      const side = d >= 0 ? 1 : -1;
      const fx = clamp(sn.item.x + side * AHEAD, 8, L.w * T - 24);
      const playerTime = Math.abs(d) / 1.8;
      const speed = clamp(Math.abs(fx - sn.item.x) / (playerTime * 1.45 + 30), 0.7, 2.2);
      const gy = groundAt(fx + 8);
      sn.fox = { x: fx, y: (gy ?? sn.item.y + 12) - 10, w: 16, h: 10, dir: -side, speed, mode: 'run', carry: false, t: 0, snare: sn, bubble: null };
      L.foxes.push(sn.fox);
      if (!L.toldFox) { L.toldFox = true; caption('Det er viktig å ikke vente for lenge – da kan reven stikke av med fangsten!', 200); }
      tone(240, 0.2, 'square', 0.04, 80);
    }
    for (const f of L.foxes) {
      f.t++;
      if (f.bubble && --f.bubble.t <= 0) f.bubble = null;
      const sn = f.snare;
      if (f.mode === 'run') {
        const tx = sn.item ? sn.item.x - 2 : f.x;
        f.dir = Math.sign(tx - f.x) || f.dir;
        f.x += f.dir * f.speed;
        if (sn.item && Math.abs(f.x + 8 - (sn.item.x + 6)) < 4) {
          // Too late: the fox takes the bird.
          sn.item.dead = true;
          sn.item = null;
          sn.refill = REFILL;
          f.carry = true;
          f.mode = 'flee';
          f.dir = Math.sign(f.x - p.x) || 1;
          say(p, '«Reven stakk av med fangsten!»', 120);
          tone(200, 0.3, 'sawtooth', 0.05, -80);
        }
      } else if (f.mode === 'flee') {
        f.dir = Math.sign(f.x - p.x) || f.dir;
        f.x += f.dir * 2.4;
        if (f.x < L.camX - 60 || f.x > L.camX + VW + 60) f.gone = true;
      }
      // Follow the ground, leaping over ice holes and gaps instead of running on air.
      const gy = groundAt(f.x + 8);
      if (gy == null && !f.leap) {
        let x1 = f.x + 8;
        while (groundAt(x1) == null && x1 > 0 && x1 < L.w * T) x1 += f.dir * 4;
        f.leap = { a: f.x, b: x1 - 8 + f.dir * 6, y: f.y };
      }
      if (f.leap) {
        const k = (f.x - f.leap.a) / (f.leap.b - f.leap.a);
        f.y = f.leap.y - Math.sin(Math.PI * clamp(k, 0, 1)) * 12;
        if (k < 0 || k >= 1) { f.y = f.leap.y; f.leap = null; }
      } else if (gy != null) f.y += (gy - 10 - f.y) * 0.5;
      // Jump on the fox to chase it off; it drops what it carries.
      if (!f.gone && f.mode !== 'scared' && p.vy > 0.3 && p.prevBottom <= f.y + 6 && overlap(p, f)) {
        p.vy = -4.2;
        SFX.stomp();
        puff(f.x + 8, f.y + 5, '#d9732f', 10);
        floatText(f.x + 8, f.y, 'Hysj!');
        if (f.carry) {
          f.carry = false;
          sn.refill = 0;
          sn.item = spawn({ type: 'item', kind: 'rype', tx: sn.tx, ty: sn.ty });
          L.ents.push(sn.item);
          sn.raced = true;
        }
        f.mode = 'scared';
        f.dir = Math.sign(f.x - p.x) || 1;
      }
      if (f.mode === 'scared') { f.x += f.dir * 3; if (f.x < L.camX - 60 || f.x > L.camX + VW + 60) f.gone = true; }
      if (f.gone && sn.fox === f) sn.fox = null;
    }
    L.foxes = L.foxes.filter(f => !f.gone);
  };

  VIN.onDraw = (L, cx, cy) => {
    const frames = SPR.enemies.rev;
    for (const f of L.foxes) {
      const fr = frames[Math.floor(f.t / 5) % frames.length];
      drawSprite(fr, f.x - cx, f.y - cy, f.dir < 0);
      if (f.carry) drawSprite(SPR.items.rype, f.x + (f.dir > 0 ? 10 : -6) - cx, f.y - 4 - cy, f.dir < 0);
    }
    // A little marker on snares with a bird in them when a fox is coming.
    for (const sn of L.snares) {
      if (!sn.item || !sn.fox || sn.fox.mode !== 'run') continue;
      if (Math.floor(L.t / 10) % 2) R(sn.item.x + 5 - cx, sn.item.y - 10 - cy, 2, 5, '#ff5a4a'), R(sn.item.x + 5 - cx, sn.item.y - 3 - cy, 2, 2, '#ff5a4a');
    }
  };

  VIN.speakers = L => L.foxes;
})();
