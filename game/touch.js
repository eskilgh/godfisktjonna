'use strict';
// Touch controls for phones in landscape, NES style: a four-way D-pad for the
// left thumb, one A button (jump / action) for the right. Each touch source keeps
// its own state and the game's keys are their combination, so you can walk and
// jump (or steer and reel) at the same time.
//   D-pad ◀ ▶ walk; ▼ doors / sink the lure; ▲ only in the top-down chapters.
//   A = jump / cast / reel in / continue, and hop up in the top-down chapters.
// The pads sit in the gutters beside the picture (game.js leaves room). While
// playing, the left 40% of the screen steers and the right 40% is A, measured
// from the drawn pad, so a thumb that drifts off the drawing still works.
// The pads follow the game: the A label says what A does right now, arms that do
// nothing are dimmed and a useful one (▼ at a door) glows.

(function () {
  const root = document.getElementById('touch');
  if (!root || !root.querySelector) return;
  const $ = s => root.querySelector(s);
  const zoneL = $('#zoneL'), zoneR = $('#zoneR'), pad = $('#pad'), plate = $('#plate'), btnA = $('#btnA'), sys = $('#sys');
  const padLabel = pad.querySelector('.label'), aLabel = plate.querySelector('.label');
  const arms = { left: $('.l'), right: $('.r'), jump: $('.u'), down: $('.d') };
  const source = { pad: {}, a: {} };
  const KEYS = ['left', 'right', 'jump', 'down'];
  // Fingers on the pad, newest last: a second thumb takes over, and when it
  // lifts the first one (if still down) steers again.
  const padTouches = new Map();
  const forced = new URLSearchParams(location.search).has('touch');

  // iOS Safari ignores user-scalable=no: a quick double tap on A zooms in on the
  // corner and two thumbs at once read as a pinch. Cancelling the touch events
  // stops that; the pointer events the controls use still arrive. A finger
  // lifting is also what iOS accepts as permission to start sound.
  const noZoom = e => { if (e.cancelable && !(e.target.closest && e.target.closest('#namebox'))) e.preventDefault(); };
  for (const ev of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
    document.addEventListener(ev, noZoom, { passive: false });
  }
  document.addEventListener('touchend', e => { noZoom(e); audioInit(); }, { passive: false });

  function apply() {
    // The pad and A are separate sources (see setHeld in game.js), so walking
    // and jumping, or steering and reeling, work at the same time.
    const down = [...setHeld('pad', source.pad), ...setHeld('a', source.a)];
    for (const k of down) pressed.add(k);
    if (down.length && navigator.vibrate) navigator.vibrate(8);
    pad.classList.toggle('active', padId !== null);
    plate.classList.toggle('active', aIds.size > 0);
  }

  // ---------- what the controls mean right now ----------
  let padUsed = false;
  function context() {
    const c = { wide: false, move: 'four', live: [], hint: null, padText: '', a: 'OK', aIdle: false, alert: false, sys: [], muted };
    switch (game.state) {
      case 'title': c.a = 'START'; c.sys = ['btnBoard', 'btnMute', 'btnFull']; break;
      case 'boards': c.a = 'TILBAKE'; c.live = ['left', 'right']; break;
      case 'select': c.a = 'START'; c.live = ['left', 'right']; break;
      case 'intro': case 'outro': case 'end':
        if (game.crawl && game.crawlScroll < game.crawlMax) c.a = 'SPOL';
        break;
      case 'play': {
        c.wide = true;
        c.sys = ['btnPause'];
        c.live = ['left', 'right'];
        c.a = 'HOPP';
        if (!padUsed) c.padText = 'GÅ';
        if (L.mode === 'frogger') {
          c.live = KEYS;
        } else if (L.mode === 'maze') {
          c.move = 'eight'; c.live = KEYS; c.a = ''; c.aIdle = true;
        } else if (L.mode === 'fishing') {
          const st = L.F && L.F.state;
          c.live = []; c.padText = '';
          c.a = { ready: 'KAST', charge: 'SLIPP', water: 'SVEIV', bite: 'NAPP!', fight: 'SVEIV' }[st] || '';
          c.aIdle = !c.a;
          c.alert = st === 'bite';
          if (st === 'water') { c.live = ['down']; c.hint = 'down'; c.padText = 'SENK'; }
        } else {
          c.move = 'side';
          const door = L.ents.find(e => e.type === 'door' && e.near);
          if (door) { c.live.push('down'); c.hint = 'down'; c.padText = door.to === 'main' ? 'GÅ UT' : 'GÅ INN'; }
        }
        break;
      }
    }
    return c;
  }

  let ctx = context(), shown = '';
  function sync() {
    requestAnimationFrame(sync);
    if (!document.body.classList.contains('touch')) return;
    ctx = context();
    const key = JSON.stringify(ctx);
    if (key === shown) return;
    shown = key;
    root.classList.toggle('wide', ctx.wide);
    for (const k of KEYS) {
      arms[k].classList.toggle('off', !ctx.live.includes(k));
      arms[k].classList.toggle('hint', ctx.hint === k);
    }
    padLabel.textContent = ctx.padText;
    aLabel.textContent = ctx.a;
    plate.classList.toggle('idle', ctx.aIdle);
    plate.classList.toggle('alert', ctx.alert);
    for (const b of sys.children) b.classList.toggle('show', ctx.sys.includes(b.id));
    mute.style.opacity = muted ? 0.4 : 1;
  }

  // ---------- layout: pads centred in the gutters, or hugging the edges ----------
  function layout() {
    touchOverlap = 0;
    if (!document.body.classList.contains('touch')) return;
    const W = innerWidth, H = innerHeight, ins = safeInsets();
    const P = touchPadSize(), A = Math.round(P * 0.62), plateW = A * 1.28;
    const canvas = screen.getBoundingClientRect();
    const gutL = canvas.left, gutR = W - canvas.right;
    root.style.setProperty('--pad', P + 'px');
    root.style.setProperty('--abtn', A + 'px');
    // Keep clear of the screen edge too: iOS turns a swipe from the edge into "back".
    const padCx = gutL - ins.l >= P + 16 ? ins.l + (gutL - ins.l) / 2 : ins.l + 12 + P / 2;
    const aCx = gutR - ins.r >= plateW + 16 ? W - ins.r - (gutR - ins.r) / 2 : W - ins.r - 12 - plateW / 2;
    // Pads that have to overlap the picture (16:9 phones) go see-through and move
    // down over the ground, away from the player in the middle of the screen.
    const over = padCx + P / 2 > gutL + 6 || aCx - plateW / 2 < canvas.right - 6;
    const cy = over ? H - ins.b - P / 2 - 24 : Math.min(H * 0.62, H - ins.b - P / 2 - 26);
    pad.style.left = (padCx - P / 2) + 'px';
    pad.style.top = (cy - P / 2) + 'px';
    pad.classList.toggle('over', over);
    touchOverlap = over ? Math.max(padCx + P / 2 - gutL, canvas.right - (aCx - plateW / 2), 0) : 0;
    const zr = zoneR.getBoundingClientRect();
    plate.style.left = (aCx - zr.left) + 'px';
    plate.style.top = cy + 'px';
    plate.classList.toggle('over', over);
    sys.style.left = (gutR - ins.r >= 58 ? W - ins.r - (gutR - ins.r) / 2 : W - ins.r - 30) + 'px';
    sys.style.top = (ins.t + 10) + 'px';
  }
  addEventListener('resize', layout);
  // Some phones report the new size a moment after turning.
  addEventListener('orientationchange', () => setTimeout(() => { resize(); layout(); }, 250));

  // Show or hide the controls with whatever was used last: a touch brings them
  // back, a real keyboard hides them (unless forced with ?touch).
  function setTouch(on) {
    if (on === document.body.classList.contains('touch')) return;
    document.body.classList.toggle('touch', on);
    shown = '';
    resize();
    layout();
  }
  // The first touch also goes fullscreen (and locks landscape) where the browser
  // allows it, so the address bar doesn't eat the picture. Browsers only allow
  // that from a tap, never on load. Once per visit: leaving it again is respected.
  // Fullscreen is only allowed when the finger lifts, so that part waits for pointerup.
  let autoFull = !forced;
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); }, true);
  addEventListener('touchstart', () => setTouch(true), { capture: true, passive: true });
  addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch') return;
    const own = e.target.closest && e.target.closest('#btnFull');  // that button toggles by itself
    if (autoFull && !own && canFullscreen() && !isFullscreen() && !standalone()) toggleFullscreen();
    autoFull = false;
  }, true);
  addEventListener('keydown', e => { if (!forced && KEYMAP[e.code] && e.target.tagName !== 'INPUT') setTouch(false); }, true);

  // ---------- fingers ----------
  // Each zone follows its own fingers. Phones get touch events: every browser
  // reports each finger there, while Firefox on Android loses the second
  // finger's pointer events, so two thumbs (walk + jump) didn't work. Touch
  // events stay with the element they started on, so no capture is needed.
  // Pointer events are kept for the mouse (and ?touch on a computer).
  const hasTouch = 'ontouchstart' in window;
  function track(zone, start, move, end) {
    const each = (e, fn) => {
      if (e.cancelable) e.preventDefault();
      for (const t of e.changedTouches) fn('t' + t.identifier, t.clientX, t.clientY);
    };
    zone.addEventListener('touchstart', e => { audioInit(); each(e, start); }, { passive: false });
    zone.addEventListener('touchmove', e => each(e, move), { passive: false });
    for (const ev of ['touchend', 'touchcancel']) zone.addEventListener(ev, e => each(e, end), { passive: false });

    const mine = e => !(hasTouch && e.pointerType === 'touch');
    zone.addEventListener('pointerdown', e => {
      if (!mine(e)) return;
      e.preventDefault();
      audioInit();
      try { zone.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already-released pointer */ }
      start('p' + e.pointerId, e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', e => { if (mine(e)) move('p' + e.pointerId, e.clientX, e.clientY); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      zone.addEventListener(ev, e => { if (mine(e)) end('p' + e.pointerId, e.clientX, e.clientY); });
    }
  }

  // ---------- D-pad ----------
  // Directions are read from the thumb's position relative to the drawn pad,
  // anywhere in the left zone.
  let padId = null;
  function padUpdate(id, x, y) {
    padTouches.delete(id);
    padTouches.set(id, { x, y });
    padId = id;
    const r = pad.getBoundingClientRect();
    const dx = (x - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (y - (r.top + r.height / 2)) / (r.height / 2);
    const want = { left: false, right: false, jump: false, down: false };
    const h = dx < 0 ? 'left' : 'right', v = dy < 0 ? 'jump' : 'down';
    if (Math.hypot(dx, dy) > 0.22) {
      if (ctx.move === 'eight') {
        // Eight 45° sectors, so diagonals are as easy to hit as straight moves.
        const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
        if (sector !== 2 && sector !== -2) want[h] = true;
        if (sector !== 0 && Math.abs(sector) !== 4) want[v] = true;
      } else if (ctx.move === 'side') {
        // Side view: up does nothing, so a thumb resting high still walks;
        // ▼ only when pointing clearly down.
        if (dy > 0 && dy > Math.abs(dx)) want.down = true;
        else if (Math.abs(dx) > 0.12) want[h] = true;
      } else {
        // The dominant axis wins, so a thumb slightly off-centre presses one arm.
        want[Math.abs(dx) >= Math.abs(dy) ? h : v] = true;
      }
    }
    if (!padUsed && (want.left || want.right)) padUsed = true;
    source.pad = want;
    for (const k in arms) arms[k].classList.toggle('on', want[k]);
    apply();
  }
  function padRelease() {
    padId = null;
    padTouches.clear();
    source.pad = {};
    for (const k in arms) arms[k].classList.remove('on');
    apply();
  }
  track(zoneL, padUpdate, (id, x, y) => {
    if (!padTouches.has(id)) return;
    if (id === padId) padUpdate(id, x, y);
    else padTouches.set(id, { x, y });
  }, id => {
    if (!padTouches.delete(id)) return;
    if (!padTouches.size) return padRelease();
    if (id !== padId) return;
    const [last, at] = [...padTouches].pop();
    padUpdate(last, at.x, at.y);
  });

  // ---------- A ----------
  const aIds = new Set();
  function aRelease() {
    aIds.clear();
    btnA.classList.remove('down');
    source.a = {};
    apply();
  }
  track(zoneR, id => {
    aIds.add(id);
    btnA.classList.add('down');
    source.a = { jump: true };
    apply();
  }, () => {}, id => {
    if (!aIds.delete(id) || aIds.size) return;
    aRelease();
  });

  // A notification or app switch can swallow the pointer-up; let go of everything.
  const releaseAll = () => { padRelease(); aRelease(); };
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  // ---------- system buttons ----------
  function sysButton(id, action, onUp) {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audioInit(); b.classList.add('down'); if (!onUp) action(b); });
    b.addEventListener('pointerup', () => { if (onUp && b.classList.contains('down')) action(b); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => b.classList.remove('down'));
    return b;
  }
  sysButton('btnPause', () => pressed.add('esc'));
  sysButton('btnBoard', () => pressed.add('board'));
  const mute = sysButton('btnMute', () => pressed.add('mute'));
  sysButton('btnFull', toggleFullscreen, true);
  if (!canFullscreen()) document.getElementById('btnFull').remove();

  layout();
  sync();
})();
