'use strict';
// Runs last: debug URL parameters, then the main loop.
if (params.has('level')) {
  game.charKey = CHARACTERS[params.get('char')] ? params.get('char') : 'gutten';
  startIntro(clamp(+params.get('level') - 1 || 0, 0, LEVELS.length - 1));
  if (params.has('play')) setState('play');
  if (params.has('x')) {
    const tx = +params.get('x');
    let ty = 0;
    while (ty < L.h && !isSolid(tx, ty) && tileAt(tx, ty) !== '=') ty++;
    Object.assign(L.player, { x: tx * T + 3, y: ty * T - L.player.h });
    updateCamera(true);
  }
}
if (params.has('area') && L) {
  L.fade = { t: 14, door: { to: params.get('area') } };
  updateFade();
}
if (params.get('state') === 'outro') startOutro();
else if (params.get('state') === 'end') { game.card = EPILOGUE; setState('end'); }
else if (params.has('state')) setState(params.get('state'));
// Debug: ?hold=right|left holds a direction while fast-forwarding.
if (params.has('hold')) keys[params.get('hold')] = true;
for (let i = 0; i < (+params.get('ff') || 0); i++) { step(); pressed.clear(); }
if (params.has('hold')) keys[params.get('hold')] = false;

// Debug: ?map=N opens the chapter map for level N.
if (params.has('map')) {
  game.charKey = CHARACTERS[params.get('char')] ? params.get('char') : 'gutten';
  startMap(clamp(+params.get('map') - 1 || 0, 0, LEVELS.length - 1));
  for (let i = 0; i < (+params.get('ff') || 0); i++) { step(); pressed.clear(); }
}

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(100, now - last);
  last = now;
  while (acc >= 1000 / 60) {
    step();
    pressed.clear();
    acc -= 1000 / 60;
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug: ?bubbletest gives everyone nearby a long line at once.
if (params.has('bubbletest') && L && L.ents) {
  for (const e of [...L.ents.filter(e => e.type === 'npc'), L.player]) say(e, '«Det gjaldt å sikte etter det svarte øyet med et rødt øyenbryn over.»', 9999);
}

// Debug: ?frogrow=N puts the Frogger player on row N.
if (params.has('frogrow') && L && L.mode === 'frogger') {
  L.player.y = +params.get('frogrow') * T;
  L.camY = clamp(L.player.y - VH * 0.55, 0, L.h * T - VH);
}

// Debug: ?give=kind:n sets an item count (e.g. ?give=ris:6).
if (params.has('give') && L) {
  const [kind, n] = params.get('give').split(':');
  L.counts[kind] = +n || 1;
}

// Debug: ?dusk=0.4 starts the maze's return phase with 40 % of the time left.
if (params.has('dusk') && L && L.mode === 'maze') {
  L.phase = 'return';
  L.counts.storfisk = 1;
  L.timer = Math.round(L.timerMax * +params.get('dusk'));
}
