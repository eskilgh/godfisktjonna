'use strict';
// Touch controls for phones in landscape, NES style: a four-way D-pad for the
// left thumb, one A button (jump / action) for the right. Each touch source keeps
// its own state and the game's keys are their combination, so you can walk and
// jump (or steer and reel) at the same time.
//   D-pad ◀ ▶ walk; ▼ doors / sink the lure; ▲ only in the top-down chapters.
//   A = jump / cast / reel in / continue, and hop up in the top-down chapters.

(function () {
  const pad = document.getElementById('pad');
  if (!pad || !pad.querySelector) return;
  const arms = { left: pad.querySelector('.l'), right: pad.querySelector('.r'), jump: pad.querySelector('.u'), down: pad.querySelector('.d') };
  const source = { pad: {}, a: {} };
  const KEYS = ['left', 'right', 'jump', 'down'];

  function apply() {
    for (const k of KEYS) {
      const on = !!(source.pad[k] || source.a[k]);
      if (on && !keys[k]) {
        pressed.add(k);
        if (navigator.vibrate) navigator.vibrate(8);
      }
      keys[k] = on;
    }
  }

  // In menus and the top-down chapters the pad goes all four ways; in the
  // side-view chapters up does nothing (jump is on A) so walking never jumps.
  const fourWay = () => game.state !== 'play' || (L && (L.mode === 'frogger' || L.mode === 'maze'));

  // ---------- D-pad ----------
  let padId = null;
  function padUpdate(e) {
    const r = pad.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const dead = 0.22;
    const want = { left: false, right: false, jump: false, down: false };
    if (Math.max(Math.abs(dx), Math.abs(dy)) > dead) {
      // The dominant axis wins, so a thumb slightly off-centre presses one arm.
      if (Math.abs(dx) >= Math.abs(dy)) want[dx < 0 ? 'left' : 'right'] = true;
      else want[dy < 0 ? 'jump' : 'down'] = true;
      // Diagonals in the maze, where moving both ways at once is useful.
      if (L && L.mode === 'maze' && game.state === 'play' && Math.min(Math.abs(dx), Math.abs(dy)) > 0.5) {
        want[dx < 0 ? 'left' : 'right'] = true;
        want[dy < 0 ? 'jump' : 'down'] = true;
      }
    }
    if (!fourWay()) want.jump = false;
    source.pad = want;
    for (const k in arms) arms[k].classList.toggle('on', want[k]);
    apply();
  }
  function padRelease() {
    padId = null;
    source.pad = {};
    for (const k in arms) arms[k].classList.remove('on');
    apply();
  }
  pad.addEventListener('pointerdown', e => {
    e.preventDefault();
    audioInit();
    padId = e.pointerId;
    try { pad.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already-released pointer */ }
    padUpdate(e);
  });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padId) { e.preventDefault(); padUpdate(e); } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pad.addEventListener(ev, e => { if (e.pointerId === padId) padRelease(); });
  }

  // ---------- A and B ----------
  function faceButton(id, name, key) {
    const b = document.getElementById(id);
    const ids = new Set();
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      audioInit();
      ids.add(e.pointerId);
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already-released pointer */ }
      b.classList.add('down');
      source[name] = { [key]: true };
      apply();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      b.addEventListener(ev, e => {
        if (!ids.delete(e.pointerId) || ids.size) return;
        b.classList.remove('down');
        source[name] = {};
        apply();
      });
    }
  }
  faceButton('btnA', 'a', 'jump');

  // ---------- system buttons in the margin ----------
  function sysButton(id, action) {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); b.classList.add('down'); action(b); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => b.classList.remove('down'));
    return b;
  }
  sysButton('btnPause', () => pressed.add('esc'));
  const mute = sysButton('btnMute', b => { pressed.add('mute'); setTimeout(() => { b.style.opacity = muted ? 0.4 : 1; }, 50); });
  const el = document.documentElement;
  const full = sysButton('btnFull', () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    Promise.resolve(req.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
  });
  if (!(el.requestFullscreen || el.webkitRequestFullscreen)) full.style.display = 'none';
  mute.style.opacity = muted ? 0.4 : 1;
})();
