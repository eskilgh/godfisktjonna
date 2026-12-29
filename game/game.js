'use strict';
// Godfisktjønna – a small platformer after Ingjald's story «Barndommens sommerparadis».
// The world is drawn at 320x180 into `view`, then scaled onto `screen`.
// Text (bubbles, HUD, cards) is drawn straight onto `screen` so it stays crisp.

const VW = 320, VH = 180, T = 16;
const screen = document.getElementById('screen');
const sx = screen.getContext('2d');
const view = document.createElement('canvas');
view.width = VW;
view.height = VH;
const viewCtx = view.getContext('2d');
// Everything draws through `g`. Platform chapters draw in two layers (see
// render()): the world behind, then the figures on `fore`, so the crisp sign
// labels can go between them instead of across the face of whoever passes.
let g = viewCtx;
const fore = document.createElement('canvas');
fore.width = VW;
fore.height = VH;
const foreCtx = fore.getContext('2d');
let S = 3;

// Touch screens (body.touch) get on-screen controls and touch wording in prompts.
function isTouch() { return !!(document.body && document.body.classList.contains('touch')); }
const byInput = (keyText, touchText) => isTouch() ? touchText : keyText;

// Size of the touch D-pad in css px; touch.js draws it, resize() makes room for it.
// touchOverlap: how far (screen px) the pads reach into the picture, set by touch.js.
let touchOverlap = 0;
const touchPadSize = () => Math.round(Math.max(88, Math.min(140, innerHeight * 0.28)));
function safeInsets() {
  const cs = getComputedStyle(document.documentElement), px = v => parseFloat(cs.getPropertyValue(v)) || 0;
  return { l: px('--sal'), r: px('--sar'), t: px('--sat'), b: px('--sab') };
}

function resize() {
  let fit = Math.min(innerWidth / VW, innerHeight / VH);
  if (isTouch()) {
    // Shrink the picture so the pads fit in black gutters on either side, but never
    // below 85% of the screen height; on 16:9 phones the pads overlap a little instead.
    const ins = safeInsets(), gutter = Math.max(ins.l, ins.r) + touchPadSize() + 18;
    fit = Math.min(fit, Math.max((innerWidth - 2 * gutter) / VW, 0.85 * innerHeight / VH));
    S = fit;
  } else {
    // Whole-number scaling keeps pixels crisp on desktop.
    S = fit < 1 ? fit : Math.floor(fit);
  }
  screen.width = Math.round(VW * S);
  screen.height = Math.round(VH * S);
}
addEventListener('resize', resize);
resize();

// ---------- input ----------
const keys = { left: false, right: false, jump: false, down: false };
const pressed = new Set();
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down',
  Enter: 'ok', Escape: 'esc', KeyM: 'mute', KeyT: 'board',
};
// Every input source (keyboard, touch D-pad, touch A) holds its own keys and
// `keys` is their union, so one source letting go never cancels a key another
// source still holds. Returns the keys that just went down.
const held = { kb: {} };
function setHeld(src, state) {
  held[src] = state;
  const names = new Set(Object.keys(keys));
  for (const s in held) for (const k in held[s]) names.add(k);
  const down = [];
  for (const k of names) {
    const on = Object.values(held).some(s => s[k]);
    if (on && !keys[k]) down.push(k);
    keys[k] = on;
  }
  return down;
}
const kbDown = new Set();
function kbSync() {
  const st = {};
  for (const c of kbDown) st[KEYMAP[c]] = true;
  setHeld('kb', st);
}
addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (!k || (e.target && e.target.tagName === 'INPUT')) return;  // typing a name
  e.preventDefault();
  if (!e.repeat) pressed.add(k);
  kbDown.add(e.code);
  kbSync();
  audioInit();
});
addEventListener('keyup', e => {
  if (kbDown.delete(e.code)) kbSync();
});
// A notification or app switch can swallow the key-up; don't keep walking.
addEventListener('blur', () => { kbDown.clear(); kbSync(); });
let tap = null;
screen.addEventListener('pointerdown', e => {
  const r = screen.getBoundingClientRect();
  tap = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  audioInit();
});
const okPressed = () => pressed.has('ok') || pressed.has('jump') || (tap && game.state !== 'play');

// ---------- sound ----------
let actx = null, muted = false;
// Called from every tap and key press: iOS only starts sound from some of them
// (lifting a finger, not touching down), so keep retrying until it plays.
function audioInit() {
  music.unlock();
  if (actx) { if (actx.state === 'suspended') actx.resume().catch(() => {}); return; }
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ }
}

// Background music. Browsers only allow playback after the first key press
// or tap, so we remember the wanted track and start it on unlock.
const MUSIC_FILES = {
  main: 'music/Gofesktjonna-8bit.mp3',
  vinter: 'music/Gofesktjonna-Vinter.mp3',
  godnatt: 'music/Gofesktjonna-Godnatt-NES-Sluttmiks.mp3',
  complete: 'music/Gofesktjonna-Level-Complete.mp3',
  // The orchestral version for the end credits (~10 MB: fetched during the last chapter).
  credits: 'music/Gofesktjonna-Med-Orkester.mp3',
};
const MUSIC_ONCE = new Set(['complete', 'credits']);   // played through once, not looped
// The music sits a little under the sound effects; the level-complete jingle,
// with nothing else going on, keeps its full volume.
const MUSIC_VOLUME = { complete: 0.55 };
const music = {
  tracks: {}, current: null, unlocked: false, volume: 0.25, ducked: 0,
  duck(frames) { this.ducked = Math.max(this.ducked, frames); this.apply(); },
  // Playback speed (pitch follows, for a more urgent feel).
  rate(r) {
    const a = this.current && this.get(this.current);
    if (!a || Math.abs(a.playbackRate - r) < 0.01) return;
    a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = false;
    a.playbackRate = r;
  },
  get(name) {
    if (typeof Audio === 'undefined') return null;
    if (!this.tracks[name]) {
      const a = new Audio(MUSIC_FILES[name]);
      a.loop = !MUSIC_ONCE.has(name);
      a.preload = 'auto';
      this.tracks[name] = a;
    }
    return this.tracks[name];
  },
  want(name) {
    if (name === this.current) return;
    const old = this.current && this.get(this.current);
    if (old) old.pause();
    this.current = name;
    const a = this.get(name);
    if (!a) return;
    a.currentTime = 0;
    this.apply();
  },
  apply() {
    const a = this.current && this.get(this.current);
    if (!a) return;
    a.volume = (MUSIC_VOLUME[this.current] ?? this.volume) * (game.state === 'pause' ? 0.4 : 1) * (this.ducked > 0 ? 0.07 : 1);
    if (muted || !this.unlocked) { a.pause(); return; }
    if (a.paused && !(MUSIC_ONCE.has(this.current) && a.ended)) a.play().catch(() => {});
  },
  unlock() {
    this.unlocked = true;
    this.apply();  // retries a play() the browser refused outside a gesture
  },
};

function wantedTrack() {
  if (game.state === 'end') return 'credits';
  // Start loading the big credits track during the last chapter, so it's ready.
  if (game.levelIndex === LEVELS.length - 1 && ['intro', 'play', 'outro', 'score'].includes(game.state)) music.get('credits');
  if (game.state === 'play' && L && L.done) return 'complete';
  if (['intro', 'play', 'pause'].includes(game.state) && L && L.def.music) return L.def.music;
  return 'main';
}
// All synthesized sound effects go through one bus: 4x louder than their
// written volumes, so they sit a bit above the music. A soft clipper (tanh)
// leaves ordinary sounds alone and rounds off the big boulder crashes.
const SFX_GAIN = 4;
let sfxBus = null;
function sfxOut() {
  if (!sfxBus) {
    const soft = actx.createWaveShaper(), n = 1024, curve = new Float32Array(n);
    // The shaper reads input in -1..1: halve it on the way in and use tanh(2x),
    // so quiet sounds get the full SFX_GAIN and only loud ones are squashed.
    for (let i = 0; i < n; i++) curve[i] = Math.tanh((i / (n - 1)) * 4 - 2);
    soft.curve = curve;
    soft.oversample = '2x';
    sfxBus = actx.createGain();
    sfxBus.gain.value = SFX_GAIN / 2;
    sfxBus.connect(soft).connect(actx.destination);
  }
  return sfxBus;
}
function tone(freq, dur, type = 'square', vol = 0.05, slide = 0, delay = 0) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + delay;
  const o = actx.createOscillator(), v = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  v.gain.setValueAtTime(vol, t0);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(v).connect(sfxOut());
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
// Filtered noise bursts, for rumbles, crashes and scraping. Optional echo send
// (a mountain-side echo for the big boulder hits).
let noiseBuf = null, echoIn = null;
function audioBus() {
  if (!actx) return null;
  if (!noiseBuf) {
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const delay = actx.createDelay(1), fb = actx.createGain(), wet = actx.createGain();
    delay.delayTime.value = 0.32; fb.gain.value = 0.38; wet.gain.value = 0.55;
    echoIn = actx.createGain();
    echoIn.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(sfxOut());
  }
  return actx;
}
function noise({ dur = 0.5, vol = 0.2, type = 'lowpass', freq = 800, freqEnd = null, q = 1, delay = 0, attack = 0.01, echo = false }) {
  if (!audioBus() || muted) return;
  const t0 = actx.currentTime + delay;
  const src = actx.createBufferSource(), f = actx.createBiquadFilter(), v = actx.createGain();
  src.buffer = noiseBuf; src.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  v.gain.setValueAtTime(0.0001, t0);
  v.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(v).connect(sfxOut());
  if (echo) v.connect(echoIn);
  src.start(t0, Math.random());
  src.stop(t0 + dur + 0.05);
}
function boomTone(freq, freqEnd, dur, vol, delay = 0, echo = false) {
  if (!audioBus() || muted) return;
  const t0 = actx.currentTime + delay;
  const o = actx.createOscillator(), v = actx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t0);
  o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  v.gain.setValueAtTime(vol, t0);
  v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(v).connect(sfxOut());
  if (echo) v.connect(echoIn);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

// The boulder on Rokjikjin.
const ROCK_SFX = {
  grind() {
    noise({ dur: 0.22, vol: 0.12, type: 'lowpass', freq: 260 + Math.random() * 80, q: 3 });
    noise({ dur: 0.12, vol: 0.04, type: 'bandpass', freq: 1800 + Math.random() * 900, q: 6, delay: Math.random() * 0.08 });
  },
  tip() {
    noise({ dur: 0.6, vol: 0.12, type: 'bandpass', freq: 500, freqEnd: 220, q: 4 });
    tone(110, 0.5, 'sawtooth', 0.06, -50, 0.05);
    for (let i = 0; i < 6; i++) noise({ dur: 0.05, vol: 0.08, type: 'highpass', freq: 2500, delay: 0.1 + i * 0.07 + Math.random() * 0.05 });
    // The rush of air as it falls.
    noise({ dur: 1.6, vol: 0.14, type: 'bandpass', freq: 250, freqEnd: 1400, q: 1.5, attack: 0.6, delay: 0.25 });
  },
  impact(power) {
    const p = Math.min(1.6, power + 0.4);
    boomTone(75, 28, 0.9 + p * 0.5, 0.55 * Math.min(1, p), 0, true);
    noise({ dur: 0.7 + p * 0.5, vol: 0.35 * Math.min(1, p), type: 'lowpass', freq: 700, freqEnd: 90, q: 0.8, echo: true });
    noise({ dur: 0.25, vol: 0.18 * Math.min(1, p), type: 'bandpass', freq: 1200, freqEnd: 400, q: 1.2 });
    // Rubble and pebbles scattering.
    for (let i = 0; i < 6 + p * 6; i++) {
      noise({ dur: 0.04 + Math.random() * 0.05, vol: 0.06 + Math.random() * 0.06, type: 'bandpass', freq: 1500 + Math.random() * 3500, q: 8, delay: 0.05 + Math.random() * (0.5 + p * 0.4) });
    }
    // A new whoosh while it falls on to the next ledge.
    noise({ dur: 1.0, vol: 0.08, type: 'bandpass', freq: 300, freqEnd: 1100, q: 1.5, attack: 0.4, delay: 0.35 });
  },
  land() {
    boomTone(60, 22, 2.2, 0.6, 0, true);
    noise({ dur: 2.6, vol: 0.4, type: 'lowpass', freq: 500, freqEnd: 60, q: 0.7, echo: true });
    noise({ dur: 0.4, vol: 0.2, type: 'bandpass', freq: 900, freqEnd: 300, q: 1 });
    for (let i = 0; i < 16; i++) noise({ dur: 0.05 + Math.random() * 0.06, vol: 0.05 + Math.random() * 0.07, type: 'bandpass', freq: 1200 + Math.random() * 3000, q: 8, delay: 0.05 + Math.random() * 1.2 });
  },
  plough() {
    noise({ dur: 0.12, vol: 0.09, type: 'bandpass', freq: 700 + Math.random() * 600, q: 2 });
    noise({ dur: 0.08, vol: 0.05, type: 'highpass', freq: 3000, delay: 0.03 });
  },
  crack() {
    noise({ dur: 0.09, vol: 0.4, type: 'highpass', freq: 1800, attack: 0.002 });
    tone(900, 0.12, 'square', 0.12, -650);
    noise({ dur: 0.7, vol: 0.12, type: 'bandpass', freq: 2600, freqEnd: 900, q: 3, delay: 0.08 });
    boomTone(110, 55, 0.6, 0.3, 0.02, true);
  },
};

const SFX = {
  jump: () => tone(300, 0.14, 'square', 0.04, 260),
  pick: () => { tone(880, 0.08, 'square', 0.04); tone(1320, 0.12, 'square', 0.04, 0, 0.07); },
  stomp: () => tone(240, 0.12, 'square', 0.05, -160),
  hurt: () => tone(180, 0.3, 'sawtooth', 0.06, -110),
  splash: () => { tone(500, 0.2, 'triangle', 0.05, -380); tone(260, 0.25, 'triangle', 0.04, -150, 0.05); },
  flag: () => [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.05, 0, i * 0.09)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.05, 0, i * 0.12)),
  talk: () => tone(620 + Math.random() * 120, 0.05, 'triangle', 0.025),
  // The black-throated loon (storlom): a real recording if music/storlom.mp3 exists, else a
  // synth wail. Either way it drowns out the music while it calls.
  lom: () => playClip('music/storlom.mp3', () => {
    music.duck(260);
    tone(520, 0.9, 'sine', 0.5, 260); tone(780, 1.2, 'sine', 0.45, -300, 0.9);
    tone(560, 0.9, 'sine', 0.42, 300, 2.2); tone(860, 1.3, 'sine', 0.38, -380, 3.1);
  }),
  // Rype (willow ptarmigan): the croaking «kok-kok-kok-kerrr» cackle.
  rype: () => playClip('music/rype.mp3', () => {
    music.duck(70);
    [0, 0.13, 0.25, 0.36, 0.46].forEach((d, i) => tone(330 - i * 18, 0.09, 'sawtooth', 0.22, -60, d));
    tone(280, 0.5, 'sawtooth', 0.2, -120, 0.58);
    tone(560, 0.45, 'square', 0.05, -200, 0.6);
  }),
  // Fjellvåk (rough-legged buzzard): a high, falling, mewing scream.
  vaak: () => playClip('music/fjellvak.mp3', () => {
    music.duck(80);
    tone(1500, 0.55, 'triangle', 0.35, -650);
    tone(1520, 0.55, 'sine', 0.2, -640, 0.02);
    tone(1350, 0.45, 'triangle', 0.25, -600, 0.62);
  }),
};

const CLIPS = {};
function playClip(src, fallback) {
  if (muted || typeof Audio === 'undefined') return;
  if (CLIPS[src] === false) { fallback(); return; }
  if (!CLIPS[src]) {
    const a = new Audio(src);
    a.addEventListener('error', () => { CLIPS[src] = false; fallback(); }, { once: true });
    CLIPS[src] = a;
  }
  const a = CLIPS[src];
  a.currentTime = 0;
  a.volume = 1;
  music.duck(Math.round((isFinite(a.duration) && a.duration ? a.duration : 3) * 60) + 30);
  a.play().catch(() => {});
}

// ---------- small helpers ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function R(x, y, w, h, c, ctx = g) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
function blob(cx, cy, r, c, ctx = g) {
  ctx.fillStyle = c;
  for (let dy = -r; dy <= r; dy++) {
    const hw = Math.round(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
  }
}
function tri(cx, top, h, halfW, c, ctx = g) {
  ctx.fillStyle = c;
  for (let i = 0; i < h; i++) {
    const w = Math.round(halfW * (i + 1) / h);
    ctx.fillRect(Math.round(cx - w), Math.round(top + i), w * 2, 1);
  }
}

// ---------- sprites ----------
const SPR = { players: {}, npcs: {}, enemies: {}, items: {} };
for (const [k, def] of Object.entries(CHARACTERS)) {
  SPR.players[k] = { normal: buildHuman(def), winter: buildHuman(def, { winter: true }) };
}
for (const [k, def] of Object.entries(NPCS)) SPR.npcs[k] = buildHuman(def);
for (const [k, def] of Object.entries(ENEMY_GRIDS)) SPR.enemies[k] = def.frames.map(f => gridToCanvas(f, def.pal));
for (const [k, def] of Object.entries(ITEM_GRIDS)) SPR.items[k] = gridToCanvas(def.rows, def.pal);

function drawSprite(img, x, y, flip, ctx = g) {
  x = Math.round(x); y = Math.round(y);
  if (!flip) { ctx.drawImage(img, x, y); return; }
  ctx.save();
  ctx.translate(x + img.width, y);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

// ---------- game state ----------
const params = new URLSearchParams(location.search);
const CHAR_KEYS = Object.keys(CHARACTERS);
// Alternative gameplay modes register here (see topdown.js, fishing.js).
// A mode provides load(def, index) -> L, update(), draw() and optionally drawText().
// It must set L.done when the chapter is won and call startOutro() when finished.
const MODES = {};
const game = { state: 'title', t: 0, sel: 0, charKey: 'gutten', levelIndex: 0, stateT: 0, card: null,
  // Story texts scroll like credits; ?nocrawl shows the old parchment cards.
  crawl: !new URLSearchParams(location.search).has('nocrawl'), crawlScroll: 0, crawlMax: Infinity };
let L = null;

function setState(s) { game.state = s; game.stateT = 0; game.crawlScroll = 0; game.crawlMax = Infinity; }

// Scrolling text interludes: advance the scroll (fast while ▲/space is held).
// Returns true when the reader may continue; the first Enter only skips to the end.
function crawlStep() {
  if (!game.crawl) return true;
  game.crawlScroll = Math.min(game.crawlMax, game.crawlScroll + (keys.jump ? 2.6 : 0.34));
  return game.crawlScroll >= game.crawlMax;
}
function crawlReady() {
  if (!game.crawl || game.crawlScroll >= game.crawlMax) return true;
  game.crawlScroll = game.crawlMax;
  return false;
}
// Enter or a tap skips to the end of the text, then continues; ▲/space/A (held to
// fast-forward) also continues once the text has finished.
function crawlContinue(minT) {
  if (game.stateT <= minT) return false;
  if (!game.crawl) return okPressed();
  if (pressed.has('ok') || tap) return crawlReady();
  return pressed.has('jump') && game.crawlScroll >= game.crawlMax;
}

// ---------- entities ----------
const BOAT_SPEED = 1.5;  // global multiplier for every boat
const BOAT_SIZE = 1.2;   // and for their length
const ENEMY_SIZE = { mygg: [11, 6], kvalme: [14, 9], vaak: [20, 10], lemen: [10, 7], rev: [16, 10] };
const GOAL_SIZE = { farm: [76, 54], hytte: [72, 50], atting: [14, 19], gamma: [52, 40], boulder: [28, 24], sign: [24, 26], rowboat: [44, 12] };
const ITEM_INFO = {
  fisk: { name: 'fisk' },
  tekake: { name: 'Steinkjer-tekake', say: '«Den tar vi med til Godfisktjønna!»' },
  geitost: { name: 'geitost', say: '«Geitost fra Rørvik ysteri!»' },
  donkraft: { name: 'donkraft', carry: true, say: '«Den var så tung!»' },
  ris: { name: 'bjørkeris' },
  molte: { name: 'molter' },
  storfisk: { name: 'storørret', sprite: 'fisk', scale: 2, say: '«En ørret på rundt et kilo, ekstra rød i kjøttet!»' },
  rype: { name: 'ryper', sfx: 'rype' },
  // Total weight of fish (grams), shown in kilos.
  vekt: { name: 'vekt', sprite: 'fisk', fmt: g => (g / 1000).toFixed(1).replace('.', ',') },
};

function spawn(d) {
  const e = { ...d, t: 0, dead: false };
  const gx = d.tx * T, gy = d.ty * T;
  switch (d.type) {
    case 'npc':
      Object.assign(e, { x: gx + 2, y: gy - 22, w: 12, h: 22, qi: 0, cool: 30, face: -1 });
      break;
    case 'item':
      Object.assign(e, { x: gx + 2, y: gy + 2, w: 12, h: 12, ph: Math.random() * 6 });
      break;
    case 'enemy': {
      const [w, h] = ENEMY_SIZE[d.kind];
      Object.assign(e, { w, h, x: gx, y: gy, x0: gx, y0: gy, dir: -1, ox: 0, ph: Math.random() * 6, mode: 'patrol', cool: 0 });
      if (d.kind === 'lemen' || d.kind === 'rev') e.y = gy - h;
      e.range = (d.range || 2) * T;
      break;
    }
    case 'decor':
      Object.assign(e, { x: gx, y: gy, w: 0, h: 0 });
      break;
    case 'goal': {
      const [w, h] = GOAL_SIZE[d.kind];
      Object.assign(e, { x: gx, y: gy - h, w, h, nag: 0 });
      break;
    }
    case 'flag':
      Object.assign(e, { x: gx + 4, y: gy - 24, w: 10, h: 24, up: 0 });
      break;
    case 'door':
      Object.assign(e, { x: gx + (d.dx || 0), y: gy - 20, w: 14, h: 20, near: false });
      break;
    case 'plat':
      // Chained boats share travel time and start at opposite ends, so they
      // always meet at the hand-over point.
      // Longer boats travel a correspondingly shorter range, so the far end stays put.
      const base = d.big ? 64 : 40, w = Math.round(base * BOAT_SIZE);
      Object.assign(e, { y: d.row * T - 6, w, h: 7, x0: d.tx0 * T, x1: d.tx1 * T - (w - base), dx: 0, wait: 30, speed: (d.speed || 0.6) * BOAT_SPEED });
      e.x = d.start === 'end' ? e.x1 : e.x0;
      e.dir = d.start === 'end' ? -1 : 1;
      break;
    case 'say':
    case 'narr':
      Object.assign(e, { x: gx, y: gy, w: d.tw * T, h: d.th * T, fired: false });
      break;
  }
  return e;
}

// A level has a 'main' area plus optional rooms (entered through doors).
// The active area's fields are copied onto L; entity lists persist per area.
function makeArea(built, theme, seed) {
  return { w: built.w, h: built.h, tiles: built.tiles, ents: built.ents.map(spawn), theme, seed, tileCanvas: null, bg: null };
}

function useArea(name) {
  if (L.area) L.areas[L.area].ents = L.ents;
  const a = L.areas[name];
  L.area = name;
  Object.assign(L, { w: a.w, h: a.h, tiles: a.tiles, ents: a.ents, theme: a.theme });
  if (!a.tileCanvas) {
    a.tileCanvas = renderTiles();
    a.bg = makeBackground(a.theme, a.seed);
  }
  L.tileCanvas = a.tileCanvas;
  L.bg = a.bg;
  L.particles = [];
}

function loadLevel(i) {
  const def = LEVELS[i];
  if (def.mode) { L = MODES[def.mode].load(def, i); return; }
  const built = def.build();
  L = {
    def, index: i, areas: {}, area: null, t: 0, counts: {}, particles: [], floats: [],
    caption: null, done: 0, camX: 0, camY: 0, fade: null, rain: [], snow: [], lastCamX: 0,
  };
  L.areas.main = makeArea(built, def.theme, i + 1);
  for (const [name, room] of Object.entries(def.rooms || {})) {
    L.areas[name] = makeArea(room.build(), room.theme, i + 50);
  }
  useArea('main');
  const st = built.start;
  L.player = {
    x: st.tx * T + 3, y: st.ty * T - 22, w: 10, h: 22, vx: 0, vy: 0, onGround: false, face: 1,
    coyote: 0, jbuf: 0, inv: 0, hearts: 3, carry: null, ride: null, walkT: 0, bubble: null, jumping: false,
    prevBottom: 0, groundTile: null,
  };
  L.checkpoint = { x: L.player.x, y: L.player.y, area: 'main' };
  // Optional per-level hooks on the level def (see e.g. donkraft.js):
  // setup(L), onUpdate(L), onDraw(L, camX, camY) (world layer, before the player),
  // drawPlayer(L, p, camX, camY), onDrawText(L), speakers(L) (extra entities with bubbles).
  if (def.setup) def.setup(L);
  updateCamera(true);
}

function enterDoor(door) {
  L.fade = { t: 0, door };
  tone(220, 0.15, 'triangle', 0.05, 120);
}

// Fade out, swap area at the midpoint, fade back in.
function updateFade() {
  const f = L.fade;
  if (++f.t === 15) {
    const from = L.area;
    useArea(f.door.to);
    const back = L.ents.find(e => e.type === 'door' && e.to === from);
    const p = L.player;
    if (back) {
      p.x = back.x + back.w / 2 - p.w / 2;
      p.y = back.y + back.h - p.h;
    }
    Object.assign(p, { vx: 0, vy: 0, ride: null, bubble: null });
    updateCamera(true);
  }
  if (f.t >= 30) L.fade = null;
}

// ---------- tiles & physics ----------
const SOLID = new Set(['#', 'S', 'I', 'C']);
function tileAt(tx, ty) {
  if (tx < 0 || tx >= L.w) return 'S';
  if (ty < 0 || ty >= L.h) return '.';
  return L.tiles[ty][tx];
}
const isSolid = (tx, ty) => SOLID.has(tileAt(tx, ty));
// Slope tiles: '/' rises to the right, '\\' rises to the left. Solid below the diagonal.
const SLOPES = new Set(['/', '\\']);
function slopeSurface(c, tx, ty, px) {
  const local = clamp(px - tx * T, 0, T);
  return c === '/' ? ty * T + (T - local) : ty * T + local;
}

function moveX(b, dx) {
  if (!dx) return;
  b.x += dx;
  const top = Math.floor(b.y / T), bot = Math.floor((b.y + b.h - 0.01) / T);
  const edge = dx > 0 ? b.x + b.w - 0.01 : b.x;
  const tx = Math.floor(edge / T);
  for (let ty = top; ty <= bot; ty++) {
    if (isSolid(tx, ty)) {
      const lip = ty * T;
      if (b.onGround && lip >= b.y + b.h - 9 && !isSolid(tx, ty - 1) && !isSolid(tx, Math.floor((lip - b.h) / T))) {
        b.y = lip - b.h;
        return;
      }
      b.x = dx > 0 ? tx * T - b.w : (tx + 1) * T;
      b.vx = 0;
      b.hitWall = true;
      return;
    }
  }
}

function moveY(b, dy) {
  const prevBottom = b.y + b.h;
  b.y += dy;
  b.onGround = false;
  const l = Math.floor(b.x / T), r = Math.floor((b.x + b.w - 0.01) / T);
  if (dy > 0) {
    const fx = b.x + b.w / 2, ftx = Math.floor(fx / T), fty = Math.floor((b.y + b.h - 0.01) / T);
    for (const sty of [fty, fty - 1]) {
      const c = tileAt(ftx, sty);
      if (!SLOPES.has(c)) continue;
      const sy = slopeSurface(c, ftx, sty, fx);
      if (b.y + b.h >= sy && prevBottom <= sy + 10) {
        b.y = sy - b.h; b.vy = 0; b.onGround = true; b.groundTile = c;
        return;
      }
    }
    const ty = Math.floor((b.y + b.h - 0.01) / T);
    for (let tx = l; tx <= r; tx++) {
      const c = tileAt(tx, ty);
      if (SOLID.has(c) || (c === '=' && prevBottom <= ty * T + 0.5)) {
        b.y = ty * T - b.h;
        b.vy = 0;
        b.onGround = true;
        b.groundTile = c;
        return;
      }
    }
  } else if (dy < 0) {
    const ty = Math.floor(b.y / T);
    for (let tx = l; tx <= r; tx++) {
      if (isSolid(tx, ty)) { b.y = (ty + 1) * T; b.vy = 0; return; }
    }
  }
}

// Follow the ground down a slope instead of hopping off it.
function snapDown(b, maxDist) {
  const y0 = b.y, pb = b.prevBottom;
  b.prevBottom = b.y + b.h;
  moveY(b, maxDist);
  if (!b.onGround) b.y = y0;
  b.prevBottom = pb;
}

function inWater(b) {
  return tileAt(Math.floor((b.x + b.w / 2) / T), Math.floor((b.y + b.h - 5) / T)) === '~';
}

// ---------- bubbles & captions ----------
function say(e, text, frames) {
  e.bubble = { text, t: frames || 100 + text.length * 3 };
  SFX.talk();
}
// A caption that hasn't been up long enough to read makes the next one wait its
// turn (two story triggers a few tiles apart); `now` replaces it at once.
function caption(text, frames, now) {
  const t = frames || 200 + text.length * 3, c = { text, t, max: t }, cur = L.caption;
  if (cur && !now && cur.text !== text) {
    const read = 90 + cur.text.length * 2, shown = cur.max - cur.t;
    if (shown < read) {
      L.captionQ = [...(L.captionQ || []), c];
      cur.t = Math.min(cur.t, read - shown + 15);
      return;
    }
  }
  L.captionQ = [];
  L.caption = c;
}
// Counts the caption down; every mode's update calls this.
function tickCaption() {
  if (L.caption && --L.caption.t <= 0) L.caption = (L.captionQ && L.captionQ.shift()) || null;
}
function floatText(x, y, text, color = '#fff') { L.floats.push({ x, y, text, color, t: 60 }); }
function puff(x, y, color, n = 8, spread = 1.5) {
  for (let i = 0; i < n; i++) {
    L.particles.push({ x, y, vx: (Math.random() - 0.5) * spread * 2, vy: -Math.random() * spread * 1.5, life: 30 + Math.random() * 20, c: color, s: 2, grav: 0.06 });
  }
}

// ---------- player ----------
function updatePlayer(p) {
  const ice = p.onGround && p.groundTile === 'I';
  const carry = !!p.carry;
  const maxV = (carry ? 1.3 : 1.8) * (p.speedMul ?? 1);
  const dir = L.done || L.cutscene ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const acc = p.onGround ? (ice ? 0.06 : 0.3) : 0.2;
  if (dir) { p.vx += dir * acc; p.face = dir; }
  else p.vx *= p.onGround ? (ice ? 0.985 : 0.7) : 0.94;
  p.vx = clamp(p.vx, -maxV, maxV);
  if (L.theme.wind) p.vx -= windNow() * (p.onGround ? 0.02 : 0.05);
  if (Math.abs(p.vx) < 0.03) p.vx = 0;

  p.coyote = p.onGround ? 6 : p.coyote - 1;
  p.jbuf = pressed.has('jump') && !L.done && !L.cutscene ? 7 : p.jbuf - 1;
  if (p.jbuf > 0 && p.coyote > 0) {
    p.vy = (carry ? -4.9 : -5.9) * (p.jumpMul ?? 1);
    p.jbuf = 0; p.coyote = 0; p.jumping = true; p.ride = null;
    SFX.jump();
  }
  if (p.jumping && !keys.jump && p.vy < -2) p.vy = -2;
  if (p.vy >= 0) p.jumping = false;
  p.vy = Math.min(p.vy + 0.32, 6);

  if (p.ride) moveX(p, p.ride.dx);
  p.prevBottom = p.y + p.h;
  const wasOnGround = p.onGround;
  moveX(p, p.vx);
  pushBoulder(p);
  moveY(p, p.vy);
  if (wasOnGround && !p.onGround && !p.jumping && p.vy >= 0) snapDown(p, 10);
  p.ride = null;
  for (const e of L.ents) {
    if (e.type !== 'plat') continue;
    if (p.vy >= 0 && p.prevBottom <= e.y + 2 && p.y + p.h >= e.y && p.x + p.w > e.x + 2 && p.x < e.x + e.w - 2) {
      p.y = e.y - p.h; p.vy = 0; p.onGround = true; p.ride = e; p.groundTile = 'boat';
    }
  }
  if (p.onGround) p.walkT += Math.abs(p.vx);
  if (p.inv > 0) p.inv--;

  if (inWater(p)) {
    SFX.splash();
    puff(p.x + 5, p.y + p.h - 4, L.theme.water2, 14, 2);
    respawn('«Plask!»');
  } else if (p.y > L.h * T + 40) {
    respawn('«Au!»');
  }
}

// Every lost heart goes through here, so the score can count hits.
function loseHeart(p) {
  p.hearts--;
  if (L) L.hits = (L.hits || 0) + 1;
}

// `hit`: false when the heart was already taken (hurt() on the last heart).
function respawn(text, hit = true) {
  const p = L.player;
  if (hit) loseHeart(p);
  if (p.hearts <= 0) { p.hearts = 3; caption('Prøv igjen fra siste flagg!', 150, true); }
  if (L.checkpoint.area !== L.area) useArea(L.checkpoint.area);
  Object.assign(p, { x: L.checkpoint.x, y: L.checkpoint.y, vx: 0, vy: 0, inv: 60, ride: null });
  if (text) say(p, text, 80);
  updateCamera(true);
}

function hurt(p, fromX) {
  if (p.inv > 0 || L.done || L.cutscene) return;
  loseHeart(p);
  SFX.hurt();
  if (p.hearts <= 0) { respawn(null, false); say(p, '«Uff…»', 80); return; }
  p.inv = 90;
  p.vx = p.x + p.w / 2 < fromX ? -2.6 : 2.6;
  p.vy = -3.2;
  say(p, Math.random() < 0.5 ? '«Au!»' : '«Uff!»', 60);
}

// ---------- entity updates ----------
function updateEnemy(e, p) {
  e.t++;
  const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
  switch (e.kind) {
    case 'mygg': {
      const near = Math.abs(pcx - e.x0) < 110 && Math.abs(pcy - e.y0) < 80;
      const target = near ? clamp(pcx - e.x0, -60, 60) : 0;
      e.ox += clamp(target - e.ox, -0.35, 0.35);
      const nx = e.x0 + e.ox + Math.sin(e.t * 0.02 + e.ph) * e.range * 0.5;
      e.dir = nx > e.x ? 1 : -1;
      e.x = nx;
      e.y = e.y0 + Math.sin(e.t * 0.09 + e.ph) * 5 + (near ? clamp(pcy - e.y0 - 4, -20, 20) * 0.5 : 0);
      break;
    }
    case 'kvalme': {
      const nx = e.x0 + Math.sin(e.t * 0.012 + e.ph) * e.range;
      e.dir = nx > e.x ? 1 : -1;
      e.x = nx;
      e.y = e.y0 + Math.sin(e.t * 0.05 + e.ph) * 7;
      break;
    }
    case 'vaak': {
      if (e.mode === 'patrol') {
        if (Math.abs(pcx - e.x) < 160 && Math.random() < 0.004) SFX.vaak();
        e.x += e.dir * 0.8;
        if (e.x > e.x0 + e.range) e.dir = -1;
        if (e.x < e.x0 - e.range) e.dir = 1;
        e.y += (e.y0 - e.y) * 0.05;
        if (--e.cool <= 0 && Math.abs(pcx - e.x - 10) < 90 && pcy > e.y + 16 && pcy - e.y < 150) {
          const dx = pcx - (e.x + 10), dy = pcy - (e.y + 5), d = Math.hypot(dx, dy);
          e.vx = dx / d * 2.6; e.vy = dy / d * 2.6; e.dir = Math.sign(dx) || 1;
          e.mode = 'dive'; e.dt = 0; e.ty = pcy;
          say(e, '«Kiii-aah!»', 50);
          SFX.vaak();
        }
      } else if (e.mode === 'dive') {
        e.x += e.vx; e.y += e.vy; e.dt++;
        if (e.y + 5 > e.ty || e.dt > 80 || isSolid(Math.floor((e.x + 10) / T), Math.floor((e.y + 10) / T))) e.mode = 'rise';
      } else {
        e.y -= 1.3; e.x += e.dir * 0.6;
        if (e.y <= e.y0) { e.mode = 'patrol'; e.cool = 100; }
      }
      break;
    }
    case 'lemen':
    case 'rev': {
      const speed = e.kind === 'rev' ? 0.8 : 0.5;
      e.vy = Math.min((e.vy || 0) + 0.3, 5);
      e.hitWall = false;
      moveX(e, e.dir * speed);
      moveY(e, e.vy);
      const ahead = Math.floor((e.dir > 0 ? e.x + e.w + 1 : e.x - 1) / T);
      const below = Math.floor((e.y + e.h + 2) / T);
      if (e.hitWall || (e.onGround && !isSolid(ahead, below) && tileAt(ahead, below) !== '=')) e.dir *= -1;
      if (e.y > L.h * T) e.dead = true;
      break;
    }
  }

  if (!overlap(p, { x: e.x + 1, y: e.y + 1, w: e.w - 2, h: e.h - 2 })) return;
  if (p.vy > 0.3 && p.prevBottom <= e.y + 6) {
    e.dead = true;
    p.vy = keys.jump ? -5.6 : -4.2;
    p.jumping = keys.jump;
    SFX.stomp();
    puff(e.x + e.w / 2, e.y + e.h / 2, e.kind === 'kvalme' ? '#a6c96a' : '#d8d0c0', 10);
    floatText(e.x + e.w / 2, e.y, e.kind === 'kvalme' ? 'Puh!' : 'Pang!');
  } else {
    hurt(p, e.x + e.w / 2);
  }
}

// Rokjikjin: «Jeg ble frista til å velte ned en svær stein som landa i lia nedafor,
// der den pløyde ei svart fure gjennom tyrihjelmkrattet inntil den stansa mot en bjørklegg.»
function updateBoulder(e, p) {
  e.state = e.state || 'rest';
  if (e.debris) updateDebris(e);
  const groundUnder = () => {
    const tx = Math.floor((e.x + 14) / T), ty = Math.floor((e.y + e.h + 1) / T);
    return tx >= 0 && tx < L.w && isSolid(tx, ty);
  };
  if (e.state === 'rest' || e.state === 'push') {
    if (e.state === 'push' && --e.pushT <= 0) e.state = 'rest';
    // Tipping point: the middle of the stone is past the edge.
    const midTx = Math.floor((e.x + 14) / T), ty = Math.floor((e.y + e.h + 1) / T);
    if (!isSolid(midTx, ty)) {
      e.state = 'roll'; e.vy = 0; e.vx = 0.8; e.onGround = false; e.trail = []; e.hop = 0; e.hv = 0; e.bumpT = 10; e.debris = [];
      L.cutscene = true;
      say(p, '«Der gikk den!»', 90);
      ROCK_SFX.tip();
      music.duck(420);
    }
  } else if (e.state === 'roll') {
    // Down the mountainside like the climb up: hugging the slope and gathering
    // speed going down, slowing a little on the flat bits. It bounces as it goes:
    // e.hop is its height above the ground (drawn, not physical), so a jump on a
    // steep slope never leaves it hanging far above the hillside.
    e.x += e.vx;
    const mid = e.x + 14, gy = groundY(mid, e.y + e.h - 12);
    if (e.onGround && gy - (e.y + e.h) <= Math.abs(e.vx) + 2) {
      e.y = gy - e.h;
      e.vy = 0;
      const fall = groundY(mid + 6, gy - 12) - groundY(mid - 6, gy - 12);   // 12 on a full slope
      e.vx = clamp(e.vx + fall * 0.012 - 0.008, 1, 3.4);
      // Kicks: off rough ground on the slopes, and a bigger one where a slope
      // flattens out (the stone slams into the flat bit).
      const ploughing = e.trail.length > 0;
      if (!ploughing && !e.hop) {
        if (e.lastFall >= 6 && fall < 3 && e.vx > 2) e.hv = 4.2 + Math.random() * 0.8;
        else if (fall >= 6 && --e.bumpT <= 0) { e.hv = 2.4 + Math.random() * 1.6; e.bumpT = 4 + Math.random() * 10; }
        if (e.hv > 0) e.hop = 0.01;
      }
      e.lastFall = fall;
      if (e.hop > 0) {
        e.hop += e.hv;
        e.hv -= 0.3;
        if (e.hop <= 0) {
          e.hop = 0;
          const v = -e.hv;
          boulderBump(e, v);
          // Smaller echo bounces until it settles.
          e.hv = v > 1.5 ? v * 0.5 : 0;
          if (e.hv > 0) e.hop = 0.01;
        }
      }
    } else {
      e.onGround = false;
      e.vy = Math.min(e.vy + 0.3, 7.5);
      if (e.y + e.h + e.vy >= gy) {
        e.y = gy - e.h;
        if (e.vy > 1.6) boulderImpact(e, Math.min(1, e.vy / 6));
        if (!e.landed) { e.landed = true; ROCK_SFX.land(); }
        e.vy = 0;
        e.onGround = true;
      } else e.y += e.vy;
    }
    e.spin = (e.spin || 0) + e.vx * 1.4;
    const grass = tileAt(Math.floor(mid / T), Math.floor((e.y + e.h + 2) / T)) === '#';
    if (!e.hop || e.hop < 3) {
      for (let i = 0; i < 2; i++) L.particles.push({ x: mid - 8 - Math.random() * 8, y: e.y + e.h - 3 - Math.random() * 6, vx: -e.vx * (0.15 + Math.random() * 0.2), vy: -0.3 - Math.random() * 0.6, life: 30 + Math.random() * 25, c: grass ? (i ? '#8a7a5a' : '#a89a80') : (i ? '#b0a898' : '#c8c2b6'), s: 2 + (Math.random() < 0.4 ? 1 : 0) });
      if (grass && L.t % 2 === 0) L.particles.push({ x: mid - 6, y: e.y + e.h - 2, vx: -1 - Math.random() * 1.5, vy: -1.5 - Math.random() * 1.5, life: 40, c: Math.random() < 0.5 ? '#5a4632' : '#4e7a34', s: 2, grav: 0.15 });
    }
    if (e.onGround && L.t % 9 === 0) ROCK_SFX.grind();
    // Through the tyrihjelm: a black furrow, flattened stalks, flying petals.
    const plants = L.ents.filter(d => d.type === 'decor' && d.kind === 'tyrihjelm' && d.x < e.x + e.w - 4 && d.x + 14 > e.x + 4 && Math.abs(d.y - (e.y + e.h)) < 10);
    if (plants.length && e.onGround) {
      e.vx = Math.max(1.4, e.vx * 0.985);
      e.trail.push({ x: mid, y: e.y + e.h });
      for (const d of plants) if (!d.flat) {
        d.flat = true;
        for (let i = 0; i < 6; i++) L.particles.push({ x: d.x + 8, y: d.y - 10, vx: (Math.random() - 0.3) * 2, vy: -Math.random() * 2, life: 45, c: i % 2 ? '#6a5ad0' : '#4a4ab0', s: 1, grav: 0.06 });
      }
      if (L.t % 8 === 0) ROCK_SFX.plough();
    }
    // The birch at the foot stops it, and shakes from the blow.
    const birch = L.ents.find(d => d.type === 'decor' && d.kind === 'birch' && d.x + 7 - (e.x + e.w) < 2 && d.x + 7 > e.x && Math.abs(d.y - (e.y + e.h)) < 10);
    if (birch || e.x + e.w >= L.w * T - 2) {
      if (birch) {
        e.x = birch.x + 7 - e.w;
        birch.hitT = L.t;
        for (let i = 0; i < 14; i++) L.particles.push({ x: e.x + e.w, y: e.y + 6 + Math.random() * 14, vx: Math.random() * 1.5, vy: -Math.random() * 1.5, life: 50, c: i % 2 ? '#ece7dc' : '#2a2a2a', s: 1, grav: 0.05 });
        for (let i = 0; i < 36; i++) L.particles.push({ x: birch.x - 4 + Math.random() * 26, y: birch.y - 46 + Math.random() * 18, vx: (Math.random() - 0.5) * 1.6 + 0.3, vy: -Math.random() * 0.8, life: 120 + Math.random() * 80, c: i % 3 ? (i % 2 ? '#5e9e46' : '#447a34') : '#8cc06a', s: 1 + (i % 4 === 0 ? 1 : 0), grav: 0.012 });
        puff(e.x + e.w, e.y + e.h - 4, '#a89a80', 26, 2.5);
      }
      e.state = 'still'; e.holdT = 110;
      L.hitStop = 7;
      L.shake = Math.max(L.shake || 0, 24);
      ROCK_SFX.land();
      ROCK_SFX.crack();
    }
  } else if (e.state === 'still') {
    if (--e.holdT <= 0) {
      e.state = 'done';
      L.cutscene = false;
      L.done = 1;
      say(p, L.def.winSay || '«Fram!»', 200);
      if (L.def.winCaption) caption(L.def.winCaption, 230, true);
    }
  }
}

// The stone landing from a bounce on the mountainside: dust, a thud, and a
// small shake for the bigger ones.
function boulderBump(e, v) {
  if (v > 2.6) {
    for (let i = 0; i < v * 1.2; i++) {
      e.debris.push({ x: e.x + 4 + Math.random() * 20, y: e.y + e.h - 6, vx: e.vx * (0.6 + Math.random() * 0.7), vy: -1.5 - Math.random() * 2.5, r: 1.5 + Math.random() * 2, spin: 0, life: 200 + Math.random() * 120 });
    }
  }
  if (v > 3.2) { boulderImpact(e, Math.min(1, v / 7)); return; }
  puff(e.x + 14, e.y + e.h, '#a89a80', Math.round(4 + v * 4), 1 + v * 0.3);
  for (let i = 0; i < v * 2; i++) L.particles.push({ x: e.x + 6 + Math.random() * 16, y: e.y + e.h - 2, vx: (Math.random() - 0.5) * 2.5, vy: -0.5 - Math.random() * 1.5, life: 35, c: i % 2 ? '#7d828a' : '#6a5a44', s: 2, grav: 0.18 });
  if (v > 2) L.shake = Math.max(L.shake || 0, Math.round(v * 3));
  tone(70 + Math.random() * 20, 0.12 + v * 0.03, 'triangle', Math.min(0.09, 0.025 + v * 0.02), -30);
}

// Pebbles knocked loose by the stone, bouncing and rolling down after it.
function updateDebris(e) {
  for (const d of e.debris) {
    d.life--;
    d.vy = Math.min(d.vy + 0.3, 6);
    d.x += d.vx;
    const gy = groundY(d.x, d.y - 6);
    if (d.y + d.vy + d.r >= gy) {
      d.y = gy - d.r;
      const fall = groundY(d.x + 4, gy - 8) - groundY(d.x - 4, gy - 8);
      d.vy = d.vy > 1.6 ? -d.vy * 0.4 : 0;
      d.vx = fall > 3 ? Math.min(3.2, d.vx + 0.08) : d.vx * 0.96;
    } else d.y += d.vy;
    d.spin += d.vx / d.r;
  }
  e.debris = e.debris.filter(d => d.life > 0 && Math.abs(d.vx) > 0.05 && d.x < L.w * T);
}

// Top of the ground (slopes included) at world x, at or below y0.
function groundY(x, y0) {
  const tx = Math.floor(x / T);
  for (let ty = Math.max(0, Math.floor(y0 / T)); ty < L.h; ty++) {
    const c = tileAt(tx, ty);
    if (SLOPES.has(c)) return slopeSurface(c, tx, ty, x);
    if (SOLID.has(c)) return ty * T;
  }
  return L.h * T;
}

function boulderImpact(e, power) {
  L.shake = Math.max(L.shake || 0, Math.round(10 + power * 12));
  puff(e.x + 14, e.y + e.h, '#a89a80', Math.round(14 + power * 16), 2 + power);
  for (let i = 0; i < 6 + power * 8; i++) {
    L.particles.push({ x: e.x + 4 + Math.random() * 20, y: e.y + e.h - 4, vx: (Math.random() - 0.5) * 4, vy: -1 - Math.random() * 3, life: 50, c: i % 3 ? '#7d828a' : '#5a5e66', s: 2 + (i % 2), grav: 0.18 });
  }
  ROCK_SFX.impact(power);
}

function pushBoulder(p) {
  for (const e of L.ents) {
    if (e.kind !== 'boulder' || e.type !== 'goal' || (e.state && e.state !== 'rest' && e.state !== 'push')) continue;
    const vOverlap = p.y + p.h > e.y + 4 && p.y < e.y + e.h;
    if (!vOverlap || p.x + p.w < e.x - 0.5 || p.x > e.x + e.w + 0.5) continue;
    if (p.x + p.w / 2 < e.x + e.w / 2) {
      // Pushing from the left: the stone creeps forward, slowly.
      const room = !isSolid(Math.floor((e.x + e.w + 1) / T), Math.floor((e.y + e.h / 2) / T));
      if (p.vx > 0 && room) {
        e.x += 0.35;
        e.state = 'push'; e.pushT = 6;
        e.spin = (e.spin || 0) + 0.35;
        if (L.t % 12 === 0) { ROCK_SFX.grind(); L.particles.push({ x: e.x + 4, y: e.y + e.h - 1, vx: -0.5, vy: -0.4, life: 20, c: '#b0a898', s: 1 }); }
        if (!e.toldPush) { e.toldPush = true; say(p, '«Den var tung…»', 80); }
      }
      p.x = e.x - p.w;
      p.vx = Math.min(p.vx, 0.35);
    } else {
      p.x = e.x + e.w;
      p.vx = Math.max(p.vx, 0);
    }
  }
}

function reqMissing() {
  const req = L.def.req || {};
  return Object.entries(req).filter(([k, n]) => (L.counts[k] || 0) < n);
}

function updateEnts(p) {
  for (const e of L.ents) {
    if (e.dead) continue;
    switch (e.type) {
      case 'plat': {
        if (e.wait > 0) { e.wait--; e.dx = 0; break; }
        e.dx = e.dir * e.speed;
        e.x += e.dx;
        if (e.x >= e.x1) { e.x = e.x1; e.dir = -1; e.wait = 50; }
        if (e.x <= e.x0) { e.x = e.x0; e.dir = 1; e.wait = 50; }
        break;
      }
      case 'enemy':
        updateEnemy(e, p);
        break;
      case 'item':
        e.t++;
        if (overlap(p, e)) {
          e.dead = true;
          L.counts[e.kind] = (L.counts[e.kind] || 0) + 1;
          const info = ITEM_INFO[e.kind] || {};
          if (info.carry) p.carry = e.kind;
          if (info.say) say(p, info.say);
          SFX.pick();
          if (info.sfx && SFX[info.sfx]) SFX[info.sfx]();
          if (L.def.onPickup) L.def.onPickup(L, e);
          floatText(e.x + 6, e.y, '+1', '#ffe9a0');
          puff(e.x + 6, e.y + 6, '#fff3b0', 8, 1);
        }
        break;
      case 'npc': {
        e.t++;
        const dx = p.x - e.x;
        if (Math.abs(dx) > 4) e.face = Math.sign(dx);
        if (e.cool > 0) e.cool--;
        if (!e.bubble && e.cool <= 0 && Math.abs(dx) < 52 && Math.abs(p.y - e.y) < 40) {
          const q = e.quotes[e.qi++ % e.quotes.length];
          say(e, q);
          e.cool = e.bubble.t + 160;
        }
        break;
      }
      case 'flag':
        if (e.up < 1 && e.active) e.up = Math.min(1, e.up + 0.05);
        if (!e.active && overlap(p, e)) {
          for (const f of L.ents) if (f.type === 'flag') f.current = false;
          e.active = true; e.current = true;
          L.checkpoint = { x: e.x, y: e.y + e.h - p.h, area: L.area };
          p.hearts = Math.max(p.hearts, 3);
          SFX.flag();
          floatText(e.x + 5, e.y - 4, 'Flagget til topps!', '#ffd0d0');
        }
        break;
      case 'say':
        if (!e.fired && overlap(p, e)) { e.fired = true; say(p, e.text); }
        break;
      case 'door':
        e.near = overlap(p, e) && !L.done;
        if (e.near && p.onGround && !L.fade && (pressed.has('down') || pressed.has('ok'))) enterDoor(e);
        break;
      case 'narr':
        if (!e.fired && overlap(p, e)) {
          e.fired = true;
          caption(e.text);
          if (e.sfx && SFX[e.sfx]) SFX[e.sfx]();
        }
        break;
      case 'goal':
        if (e.nag > 0) e.nag--;
        if (e.kind === 'boulder') { updateBoulder(e, p); break; }
        if (!L.done && overlap(p, e)) {
          const missing = reqMissing();
          if (missing.length) {
            if (e.nag <= 0) { say(p, L.def.reqMsg || '«Jeg mangler noe…»'); e.nag = 240; }
          } else {
            L.done = 1;
            say(p, L.def.winSay || '«Fram!»', 170);
            if (L.def.winCaption) caption(L.def.winCaption, 230, true);
          }
        }
        break;
    }
    if (e.bubble && --e.bubble.t <= 0) e.bubble = null;
  }
  L.ents = L.ents.filter(e => !e.dead);
}

function updateParticles() {
  for (const q of L.particles) {
    q.x += q.vx; q.y += q.vy; q.vy += q.grav || 0; q.life--;
  }
  L.particles = L.particles.filter(q => q.life > 0);
  for (const f of L.floats) { f.y -= 0.4; f.t--; }
  L.floats = L.floats.filter(f => f.t > 0);
  // Chimney smoke.
  if (L.t % 14 === 0) {
    for (const e of L.ents) {
      const chimney = e.kind === 'farm' ? [62, -58] : e.kind === 'hytte' ? [53, -50] : e.kind === 'gamma' ? [26, -38] : null;
      if (!chimney || (e.type !== 'goal' && e.type !== 'decor')) continue;
      const bx = e.type === 'goal' ? e.x : e.x, by = e.type === 'goal' ? e.y + e.h : e.y;
      if (bx - L.camX > VW + 40 || bx - L.camX < -100) continue;
      L.particles.push({ x: bx + chimney[0], y: by + chimney[1], vx: 0.15, vy: -0.35, life: 90, c: 'rgba(230,230,235,0.6)', s: 3, smoke: true });
    }
  }
}

function windNow() {
  return (0.5 + 0.5 * Math.sin(L.t * 0.007)) * (Math.sin(L.t * 0.031) > 0.2 ? 1 : 0.35);
}

function newDrop(anywhere) {
  return {
    x: L.camX - 40 + Math.random() * (VW + 120),
    y: anywhere ? L.camY + Math.random() * VH : L.camY - 10 - Math.random() * 30,
  };
}

function updateWeather() {
  const th = L.theme;
  if (L.t % 6 === 0) {
    for (const e of L.ents) {
      if (e.kind !== 'fire' || Math.abs(e.x - L.camX - VW / 2) > VW) continue;
      L.particles.push({ x: e.x + 6 + Math.random() * 4, y: e.y - 8, vx: (Math.random() - 0.5) * 0.3, vy: -0.6, life: 40, c: '#f6b23a', s: 1 });
    }
  }
  if (th.weather === 'rain') {
    const wind = th.wind ? windNow() : 0;
    while (L.rain.length < 150) L.rain.push(newDrop(true));
    for (const d of L.rain) {
      d.x -= 0.8 + wind * 1.6;
      d.y += 5;
      const c = tileAt(Math.floor(d.x / T), Math.floor(d.y / T));
      if (c === '~' || SOLID.has(c) || c === '=' || d.y > L.camY + VH + 8) {
        if (c === '~' && Math.random() < 0.6) {
          // «Hoppere»: drops so big they make a little recoil on the water.
          const sy = Math.floor(d.y / T) * T + 3;
          L.particles.push({ x: d.x, y: sy, vx: 0, vy: -1.4, grav: 0.22, life: 12, c: th.water2, s: 1 });
        }
        Object.assign(d, newDrop(false));
      }
    }
  }
  if (th.weather === 'snow') {
    while (L.snow.length < 90) L.snow.push({ x: Math.random() * VW, y: Math.random() * VH, vy: 0.3 + Math.random() * 0.5, ph: Math.random() * 6, s: Math.random() < 0.3 ? 2 : 1 });
    const dx = L.camX - L.lastCamX;
    for (const f of L.snow) {
      f.x += Math.sin(L.t * 0.02 + f.ph) * 0.3 - dx * 0.8;
      f.y += f.vy;
      if (f.y > VH) { f.y = -2; f.x = Math.random() * VW; }
      f.x = (f.x % VW + VW) % VW;
    }
  }
  L.lastCamX = L.camX;
}

function darknessLevel() {
  const th = L.theme;
  if (th.darkRamp) {
    const [x0, x1, max] = th.darkRamp;
    return clamp((L.player.x - x0) / (x1 - x0), 0, 1) * max;
  }
  return th.dark || 0;
}

const darkCanvas = document.createElement('canvas');
darkCanvas.width = VW;
darkCanvas.height = VH;
const dg = darkCanvas.getContext('2d');

function drawDarkness() {
  const level = darknessLevel();
  if (level <= 0) return;
  dg.globalCompositeOperation = 'source-over';
  dg.clearRect(0, 0, VW, VH);
  dg.fillStyle = `rgba(6,8,24,${level})`;
  dg.fillRect(0, 0, VW, VH);
  dg.globalCompositeOperation = 'destination-out';
  const light = (x, y, r) => {
    const gr = dg.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0.75)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    dg.fillStyle = gr;
    dg.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const cx = L.camX, cy = L.camY, p = L.player;
  light(p.x + p.w / 2 - cx, p.y + p.h / 2 - cy, 62);
  for (const e of L.ents) {
    const b = e.type === 'goal' ? e.y + e.h : e.y;
    if (e.kind === 'fire') light(e.x + 8 - cx, b - 8 - cy, 58 + Math.sin(L.t * 0.3) * 3);
    if (e.kind === 'gamma') light(e.x + 26 - cx, b - 8 - cy, 40);
    if (e.kind === 'hytte') light(e.x + 21 - cx, b - 16 - cy, 30);
  }
  g.drawImage(darkCanvas, 0, 0);
}

function updateCamera(instant) {
  const p = L.player;
  const stone = L.cutscene && L.ents.find(e => e.kind === 'boulder' && e.type === 'goal');
  const fx = stone ? stone.x + 14 + (stone.vx || 0) * 16 : p.x + p.w / 2 + p.face * 24, fy = stone ? stone.y + 12 : p.y + p.h / 2;
  const tx = clamp(fx - VW / 2, 0, Math.max(0, L.w * T - VW));
  const ty = clamp(fy - VH * 0.55, 0, Math.max(0, L.h * T - VH));
  if (instant) { L.camX = tx; L.camY = ty; return; }
  const k = stone ? 0.2 : 0.1;
  L.camX += (tx - L.camX) * k;
  L.camY += (ty - L.camY) * (stone ? 0.25 : 0.12);
}

function updateLevel() {
  // A few frozen frames sell a heavy hit (the stone against the birch).
  if (L.hitStop > 0) { L.hitStop--; return; }
  L.t++;
  const p = L.player;
  updateEnts(p);
  updatePlayer(p);
  if (L.def.onUpdate) L.def.onUpdate(L);
  if (p.bubble && --p.bubble.t <= 0) p.bubble = null;
  tickCaption();
  updateParticles();
  updateWeather();
  updateCamera(false);
  if (L.done && ++L.done > 250) startOutro();
}

// ---------- flow ----------
function startIntro(i) {
  game.levelIndex = i;
  loadLevel(i);
  startIntroCard(i);
}
function startIntroCard(i) {
  const def = LEVELS[i];
  game.card = { kicker: `Kapittel ${i + 1}`, title: def.title, paras: def.intro, hint: def.hint };
  setState('intro');
}
function startOutro() {
  const def = LEVELS[game.levelIndex];
  game.card = { kicker: 'Kapittel fullført', title: def.title, paras: def.outro || [], verse: def.verse };
  if (def.verse) game.card.verseNote = 'Fra sangen om Godfisktjønna';
  if (def.outroSfx && SFX[def.outroSfx]) SFX[def.outroSfx]();
  setState('outro');
}
function afterOutro() {
  if (game.levelIndex + 1 < LEVELS.length) startMap(game.levelIndex + 1);
  else {
    game.card = EPILOGUE;
    setState('end');
  }
}

function step() {
  game.t++;
  game.stateT++;
  if (pressed.has('mute')) { muted = !muted; music.apply(); }
  switch (game.state) {
    case 'title':
      if (pressed.has('board')) openBoards();
      else if (okPressed()) setState('select');
      break;
    case 'boards':
      boardsStep();
      break;
    case 'score':
      scoreStep();
      break;
    case 'select': {
      if (pressed.has('left')) game.sel = (game.sel + CHAR_KEYS.length - 1) % CHAR_KEYS.length;
      if (pressed.has('right')) game.sel = (game.sel + 1) % CHAR_KEYS.length;
      if (tap) {
        const { x0, colW } = selectColumns();
        const i = clamp(Math.floor((tap.x * screen.width - x0) / colW), 0, 2);
        if (i === game.sel) pressed.add('ok'); else game.sel = i;
      }
      if (game.stateT > 10 && (pressed.has('ok') || pressed.has('jump'))) {
        game.charKey = CHAR_KEYS[game.sel];
        askName();
      }
      if (pressed.has('esc')) setState('title');
      break;
    }
    case 'map':
      updateMap();
      break;
    case 'intro':
      crawlStep();
      if (crawlContinue(20)) setState('play');
      break;
    case 'play':
      if (pressed.has('esc')) { setState('pause'); break; }
      if (!L.done) L.clock = (L.clock || 0) + 1;  // chapter time for the score
      if (L.mode) MODES[L.mode].update();
      else if (L.fade) updateFade();
      else updateLevel();
      break;
    case 'pause':
      if (pressed.has('esc')) setState('title');
      else if (tap && isTouch()) pauseTap(tap);
      else if (okPressed()) setState('play');
      break;
    case 'outro':
      crawlStep();
      if (crawlContinue(30)) showScore();
      break;
    case 'end':
      crawlStep();
      if (crawlContinue(30)) setState('title');
      break;
  }
  tap = null;
  music.want(wantedTrack());
  // Chapter 8: the music speeds up as darkness falls on the way back to the boat.
  const dusk = L && L.mode === 'maze' && L.phase === 'return' && !L.done && ['play', 'pause'].includes(game.state);
  music.rate(dusk ? 1 + (1 - clamp(L.timer / L.timerMax, 0, 1)) * 0.4 : 1);
  if (music.ducked > 0 && --music.ducked === 0) music.apply();
  if (game.t % 30 === 0) music.apply();
}

// ---------- background ----------
function makeBackground(th, seed) {
  const r = rng(seed * 977);
  const W = 640;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = VH; return c; };
  const far = mk(), mid = mk(), near = mk();
  const fg = far.getContext('2d'), mg = mid.getContext('2d'), ng = near.getContext('2d');
  const wave = (x, a) => a.reduce((s, [amp, k, ph]) => s + amp * Math.sin(2 * Math.PI * k * x / W + ph), 0);
  const fa = [[8, 2, r() * 6], [5, 5, r() * 6], [2, 11, r() * 6]];
  const ma = [[5, 3, r() * 6], [3, 7, r() * 6]];
  for (let x = 0; x < W; x++) {
    let top = 92 - wave(x, fa);
    for (const pk of th.peaks || []) top = Math.min(top, peakHeight(pk, x));
    R(x, top, 1, VH, th.far, fg);
    if (th.farSnow && top < 70) R(x, top, 1, Math.round((70 - top) * 0.5), th.farSnow, fg);
    R(x, 118 - wave(x, ma), 1, VH, th.mid, mg);
  }
  // Spruce silhouettes on the near layer.
  for (let x = 0; x < W; x += 6 + Math.floor(r() * 10)) {
    const h = 16 + Math.floor(r() * 18), base = 140 + Math.floor(r() * 6);
    tri(x, base - h, h, 4 + h / 6, th.near, ng);
  }
  R(0, 142, W, VH, th.near, ng);
  const clouds = [];
  if (th.clouds) for (let i = 0; i < (th.cloudCount || 6); i++) clouds.push({ x: r() * W, y: 10 + r() * 40, w: 20 + r() * 30 + (th.cloudCount ? 40 : 0) });
  return { far, mid, near, clouds };
}

function peakHeight(kind, x) {
  if (kind === 'gudfjell') {
    const d = Math.abs(x - 300);
    return d < 40 ? 48 + Math.pow(d / 40, 1.6) * 50 : 999;
  }
  if (kind === 'kvigtind') {
    const d = Math.abs(x - 470);
    return d < 45 ? 34 + d * 1.4 : 999;
  }
  if (kind === 'rokjikjin') {
    const d = x - 180;
    if (d < -30 || d > 34) return 999;
    return 58 + (d < 0 ? Math.pow(-d / 30, 2) * 40 : Math.pow(d / 34, 3) * 40) - (d > 8 && d < 16 ? 5 : 0);
  }
  return 999;
}

function drawBackground() {
  const th = L.theme, bg = L.bg;
  if (th.indoor) {
    R(0, 0, VW, VH, th.wall);
    for (let x = -Math.round(L.camX % 12); x < VW; x += 12) R(x, 0, 4, VH, th.wall2);
    const floorY = 9 * T - Math.round(L.camY);
    R(0, floorY - 28, VW, 28, th.wainscot);
    R(0, floorY - 30, VW, 2, th.wainscot2);
    for (let x = -Math.round(L.camX % 20); x < VW; x += 20) R(x, floorY - 28, 1, 28, th.wainscot2);
    return;
  }
  const grad = g.createLinearGradient(0, 0, 0, VH);
  grad.addColorStop(0, th.sky[0]);
  grad.addColorStop(1, th.sky[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, VW, VH);
  if (th.stars) {
    for (let i = 0; i < 60; i++) {
      const x = Math.floor(hash(i, 1) * VW), y = Math.floor(hash(i, 2) * 100);
      R(x, y, 1, 1, hash(i, Math.floor(L.t / 30)) > 0.93 ? '#8890b0' : '#e8ecff');
    }
  }
  if (th.sun) blob(th.sun.x, th.sun.y, th.sun.r, th.sun.c);
  const maxCamY = Math.max(0, L.h * T - VH);
  for (const c of bg.clouds) {
    const x = ((c.x - L.camX * 0.05 + L.t * 0.05) % 680 + 680) % 680 - 40;
    R(x, c.y, c.w, 4, th.cloudColor || 'rgba(255,255,255,0.85)');
    R(x + 4, c.y - 3, c.w - 10, 3, th.cloudColor || 'rgba(255,255,255,0.85)');
  }
  [[bg.far, 0.12], [bg.mid, 0.3], [bg.near, 0.55]].forEach(([img, f]) => {
    const ox = -((L.camX * f) % 640);
    const oy = Math.round((maxCamY - L.camY) * f * 0.5);
    g.drawImage(img, Math.round(ox), oy);
    g.drawImage(img, Math.round(ox) + 640, oy);
  });
}

// ---------- tiles ----------
function renderTiles() {
  const c = document.createElement('canvas');
  c.width = L.w * T;
  c.height = L.h * T;
  const t = c.getContext('2d');
  const th = L.theme;
  for (let ty = 0; ty < L.h; ty++) {
    for (let tx = 0; tx < L.w; tx++) {
      const ch = L.tiles[ty][tx];
      const x = tx * T, y = ty * T;
      const top = !SOLID.has(tileAt(tx, ty - 1)) && tileAt(tx, ty - 1) !== '~' && !SLOPES.has(tileAt(tx, ty - 1));
      if (ch === '#' && th.indoor) {
        R(x, y, T, T, th.dirt, t);
        R(x, y + (ty % 2 ? 7 : 15), T, 1, th.dirt2, t);
        R(x + ((tx + ty) % 2 ? 5 : 12), y, 1, T, th.dirt2, t);
        if (top) { R(x, y, T, 4, th.top, t); R(x, y, T, 1, th.top2, t); }
      } else if (ch === '#') {
        R(x, y, T, T, th.dirt, t);
        for (let i = 0; i < 4; i++) R(x + Math.floor(hash(tx, ty * 7 + i) * 14), y + Math.floor(hash(tx * 3 + i, ty) * 14), 2, 1, th.dirt2, t);
        if (top) {
          R(x, y, T, 5, th.top, t);
          R(x, y, T, 1, th.top2, t);
          for (let i = 0; i < 4; i++) {
            const gx = x + Math.floor(hash(tx * 5 + i, ty) * 15);
            R(gx, y - 1, 1, 1, th.top2, t);
            R(x + Math.floor(hash(tx, ty * 5 + i) * 15), y + 5, 2, 1, th.top, t);
          }
        }
        const open = c => !SOLID.has(c) && !SLOPES.has(c);
        if (open(tileAt(tx - 1, ty))) R(x, y + (top ? 5 : 0), 1, T, th.dirt2, t);
        if (open(tileAt(tx + 1, ty))) R(x + T - 1, y + (top ? 5 : 0), 1, T, th.dirt2, t);
      } else if (ch === 'S') {
        // Blocks show their edges only where the rock is exposed; inside a
        // mountain it reads as one solid mass with cracks.
        const exposed = c => !SOLID.has(c) && !SLOPES.has(c);
        const up = exposed(tileAt(tx, ty - 1)), dn = exposed(tileAt(tx, ty + 1));
        const lf = exposed(tileAt(tx - 1, ty)), rt = exposed(tileAt(tx + 1, ty));
        R(x, y, T, T, th.stone, t);
        if (up) R(x, y, T, 1, th.stone2, t);
        if (lf) R(x, y, 1, T, th.stone2, t);
        if (dn) R(x, y + T - 1, T, 1, th.stone3, t);
        if (rt) R(x + T - 1, y, 1, T, th.stone3, t);
        const k = Math.floor(hash(tx, ty) * 3);
        if (up || dn || lf || rt) {
          R(x + 4 + k * 3, y + 5, 3, 1, th.stone3, t);
          R(x + 6, y + 10 - k, 1, 2, th.stone3, t);
        } else {
          for (let i = 0; i < 3; i++) R(x + Math.floor(hash(tx * 3 + i, ty) * 13), y + Math.floor(hash(tx, ty * 3 + i) * 14), 2 + k, 1, i ? th.stone3 : th.stone2, t);
          if (hash(tx * 7, ty * 7) > 0.7) R(x + 3 + k * 2, y + 3, 1, 5 + k, th.stone3, t);
        }
        if (top && th.snowCap) R(x, y, T, 3, '#f4f8fb', t);
      } else if (ch === 'I') {
        R(x, y, T, T, '#bfe3f2', t);
        R(x, y, T, 2, '#eef9fd', t);
        R(x + 3, y + 5, 5, 1, '#ffffff', t);
        R(x + 9, y + 9, 4, 1, '#ffffff', t);
      } else if (SLOPES.has(ch)) {
        const stony = tileAt(tx, ty + 1) === 'S';
        for (let i = 0; i < T; i++) {
          const sy = Math.round(slopeSurface(ch, tx, ty, x + i + 0.5)) - y;
          R(x + i, y + sy, 1, T - sy, stony ? th.stone : th.dirt, t);
          if (stony) {
            if (hash(tx * 17 + i, ty) > 0.8) R(x + i, y + sy + 4 + Math.floor(hash(i, ty) * 6), 1, 1, th.stone3, t);
            R(x + i, y + sy, 1, 2, th.stone2, t);
          } else {
            if (hash(tx * 13 + i, ty) > 0.85) R(x + i, y + sy + 6 + Math.floor(hash(i, tx) * 6), 2, 1, th.dirt2, t);
            R(x + i, y + sy, 1, 4, th.top, t);
            R(x + i, y + sy, 1, 1, th.top2, t);
            if (hash(tx * 5 + i, ty * 3) > 0.8) R(x + i, y + sy - 1, 1, 1, th.top2, t);
          }
        }
      } else if (ch === 'C') {
        R(x, y, T, T, '#8a5a32', t);
        R(x, y, T, 3, '#d8b080', t);
        R(x, y + 3, T, 1, '#5e3a1e', t);
        R(x + 2, y + 6, T - 4, 7, '#7a4c28', t);
        R(x + 2, y + 6, T - 4, 1, '#5e3a1e', t);
      } else if (ch === '=') {
        R(x, y, T, 4, '#8a5a32', t);
        R(x, y, T, 1, '#b07a48', t);
        R(x, y + 4, T, 1, '#5e3a1e', t);
        R(x + 3, y + 1, 1, 1, '#3a2414', t);
        R(x + 12, y + 1, 1, 1, '#3a2414', t);
      }
    }
  }
  return c;
}

function drawWater() {
  const th = L.theme;
  const x0 = Math.max(0, Math.floor(L.camX / T)), x1 = Math.min(L.w, Math.ceil((L.camX + VW) / T) + 1);
  const y0 = Math.max(0, Math.floor(L.camY / T)), y1 = Math.min(L.h, Math.ceil((L.camY + VH) / T) + 1);
  for (let ty = y0; ty < y1; ty++) {
    for (let tx = x0; tx < x1; tx++) {
      if (L.tiles[ty][tx] !== '~') continue;
      const x = tx * T - L.camX, y = ty * T - L.camY;
      const surface = tileAt(tx, ty - 1) !== '~';
      if (!surface) { R(x, y, T, T, th.water); continue; }
      for (let i = 0; i < T; i++) {
        const off = Math.round(Math.sin((tx * T + i + L.t * 0.6) / 7) * 1.2) + 3;
        R(x + i, y + off, 1, T - off, th.water);
        R(x + i, y + off, 1, 1, th.water2);
      }
      if (hash(tx, Math.floor(L.t / 40)) > 0.7) R(x + 5, y + 8, 4, 1, th.water2);
    }
  }
}

// ---------- decor ----------
const DECOR = {
  birch(x, b, e) {
    // After a hit (e.hitT, the stone on Rokjikjin) it shakes, dying down over ~3 s;
    // the trunk bends more towards the top.
    const since = e && e.hitT != null ? L.t - e.hitT : Infinity;
    const sway = since < 180 ? Math.sin(since * 0.8) * 6 * (1 - since / 180) ** 1.5 : 0;
    const at = h => Math.round(sway * h / 36);
    for (let y = 0; y < 30; y += 6) R(x + 7 + at(y + 3), b - y - 6, 3, 6, '#ece7dc');
    R(x + 7 + at(24), b - 24, 2, 1, '#2a2a2a'); R(x + 8 + at(16), b - 16, 2, 1, '#2a2a2a'); R(x + 7 + at(9), b - 9, 1, 1, '#2a2a2a');
    blob(x + 9 + at(36), b - 36, 8, '#4e8a3c'); blob(x + 4 + at(31), b - 31, 5, '#5e9e46'); blob(x + 14 + at(30), b - 30, 5, '#447a34');
  },
  spruce(x, b) {
    R(x + 7, b - 6, 3, 6, '#4a3222');
    for (let i = 0; i < 36; i++) {
      const w = Math.floor((i % 9) * 0.55 + i * 0.22) + 1;
      R(x + 8 - w, b - 42 + i, w * 2 + 1, 1, i % 9 === 8 ? '#24452d' : '#2f5a3a');
      if (L.theme.winter && i % 9 === 0) R(x + 8 - w, b - 42 + i, w * 2 + 1, 1, '#f4f8fb');
    }
  },
  car(x, b) {
    blob(x + 13, b - 8, 7, '#1d1f26'); blob(x + 41, b - 8, 7, '#1d1f26');
    R(x + 2, b - 13, 52, 7, '#1d1f26');
    R(x + 14, b - 21, 24, 9, '#1d1f26');
    R(x + 16, b - 19, 9, 5, '#9fc3d8'); R(x + 27, b - 19, 9, 5, '#9fc3d8');
    R(x + 2, b - 8, 52, 1, '#c8ccd2');
    R(x + 52, b - 12, 2, 2, '#f6e7a1');
    for (const wx of [13, 41]) { blob(x + wx, b - 4, 4, '#111'); blob(x + wx, b - 4, 1, '#888'); }
  },
  house(x, b) {
    R(x, b - 56, 50, 56, '#d8d4cc'); R(x - 1, b - 58, 52, 2, '#6a6a70');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) R(x + 5 + c * 11, b - 50 + r * 11, 7, 7, '#4a6f8f');
    R(x + 21, b - 12, 8, 12, '#5a4030');
  },
  bakery(x, b, e) {
    if (e.label) { e.lx = x + L.camX + 30; e.ly = b + L.camY - 35; e.lsize = 4.2; e.lcolor = '#7a3a2a'; }
    R(x, b - 40, 60, 40, '#e9dcc4'); tri(x + 30, b - 54, 14, 34, '#7a3a2a');
    for (let i = 0; i < 6; i++) R(x + 4 + i * 9, b - 30, 9, 4, i % 2 ? '#ffffff' : '#c8423a');
    R(x + 6, b - 24, 14, 12, '#4a6f8f'); R(x + 40, b - 24, 14, 12, '#4a6f8f');
    R(x + 25, b - 18, 10, 18, '#6a4428');
  },
  gjestgiveri(x, b) {
    R(x, b - 42, 74, 42, '#e3c66a'); tri(x + 37, b - 58, 16, 42, '#a8322a');
    for (const wx of [6, 20, 46, 60]) { R(wx + x, b - 36, 9, 9, '#f6f2e6'); R(wx + x + 1, b - 35, 7, 7, '#4a6f8f'); }
    R(x + 32, b - 20, 10, 20, '#6a4428');
    // The impressive moose head over the door.
    blob(x + 37, b - 31, 4, '#6a4428'); R(x + 35, b - 28, 4, 5, '#6a4428');
    R(x + 28, b - 38, 6, 2, '#d8c8a0'); R(x + 40, b - 38, 6, 2, '#d8c8a0');
    R(x + 28, b - 41, 1, 3, '#d8c8a0'); R(x + 31, b - 41, 1, 3, '#d8c8a0');
    R(x + 42, b - 41, 1, 3, '#d8c8a0'); R(x + 45, b - 41, 1, 3, '#d8c8a0');
  },
  ysteri(x, b) {
    R(x, b - 34, 64, 34, '#a8322a'); tri(x + 32, b - 48, 14, 36, '#3d3a38');
    R(x, b - 34, 2, 34, '#f2efe6'); R(x + 62, b - 34, 2, 34, '#f2efe6');
    R(x + 24, b - 22, 16, 22, '#f2efe6'); R(x + 26, b - 20, 12, 20, '#7a2420');
    for (let i = 0; i < 12; i++) { R(x + 26 + i, b - 20 + i * 1.6, 1, 2, '#f2efe6'); R(x + 37 - i, b - 20 + i * 1.6, 1, 2, '#f2efe6'); }
    R(x + 6, b - 26, 10, 8, '#f2efe6'); R(x + 7, b - 25, 8, 6, '#4a6f8f');
    R(x + 48, b - 26, 10, 8, '#f2efe6'); R(x + 49, b - 25, 8, 6, '#4a6f8f');
  },
  farm(x, b) {
    R(x + 2, b - 38, 72, 38, '#a8322a');
    tri(x + 38, b - 56, 18, 42, '#5d8a3a');
    R(x - 4, b - 39, 84, 2, '#3a5a24');
    R(x + 58, b - 58, 7, 12, '#6d6a66');
    for (const wx of [8, 24, 52]) { R(x + wx, b - 30, 10, 10, '#f2efe6'); R(x + wx + 1, b - 29, 8, 8, '#f6d77a'); R(x + wx + 5, b - 29, 1, 8, '#f2efe6'); }
    R(x + 38, b - 22, 10, 22, '#f2efe6'); R(x + 39, b - 21, 8, 21, '#5a3418');
  },
  mine(x, b) {
    for (let i = 0; i < 48; i++) { R(x + 4 + i * 0.25, b - i, 1, 1, '#3a3a40'); R(x + 28 - i * 0.25, b - i, 1, 1, '#3a3a40'); }
    for (let i = 8; i < 48; i += 10) R(x + 4 + i * 0.25, b - i, 24 - i * 0.5, 1, '#3a3a40');
    blob(x + 16, b - 50, 5, '#3a3a40'); blob(x + 16, b - 50, 3, 'rgba(0,0,0,0)');
    R(x + 13, b - 51, 6, 2, '#8ea2b8');
    R(x - 4, b - 12, 16, 12, '#7a6a5a');
  },
  sign(x, b, e) {
    const w = Math.max(24, Math.round(e.label.length * 4.2) + 8);
    e.lx = x + L.camX + 8; e.ly = b + L.camY - 20.5;
    R(x + 7, b - 18, 2, 18, '#5e3a1e');
    R(x + 8 - w / 2, b - 26, w, 11, '#3d2a18');
    R(x + 9 - w / 2, b - 25, w - 2, 9, '#8a5a32');
  },
  fire(x, b) {
    const f = Math.sin(L.t * 0.4) > 0 ? 1 : 0;
    R(x + 2, b - 3, 12, 3, '#5a3418');
    blob(x + 8, b - 6, 4, '#e8641e'); blob(x + 8, b - 8 - f, 3, '#f6b23a'); R(x + 7, b - 13 - f, 2, 3, '#fff0a0');
  },
  hytte(x, b) {
    R(x + 6, b - 28, 60, 28, '#7a4a2a');
    for (let i = 0; i < 6; i++) R(x + 6, b - 28 + i * 5 + 4, 60, 1, '#5a3418');
    R(x + 4, b - 28, 3, 28, '#5a3418'); R(x + 65, b - 28, 3, 28, '#5a3418');
    tri(x + 36, b - 46, 18, 38, L.theme.winter ? '#f4f8fb' : '#5d8a3a');
    R(x - 2, b - 29, 76, 2, L.theme.winter ? '#d8e4ec' : '#3a5a24');
    R(x + 52, b - 50, 6, 14, '#6d6a66');
    R(x + 14, b - 22, 14, 11, '#f2efe6'); R(x + 15, b - 21, 12, 9, '#f6d77a');
    R(x + 20, b - 21, 1, 9, '#f2efe6'); R(x + 15, b - 17, 12, 1, '#f2efe6');
    R(x + 40, b - 22, 11, 22, '#4a2c16'); R(x + 48, b - 12, 2, 2, '#e8c040');
  },
  naust(x, b) {
    R(x + 2, b - 20, 40, 20, '#6d6258');
    for (let i = 0; i < 10; i++) R(x + 3 + i * 4, b - 20, 1, 20, '#544a42');
    tri(x + 22, b - 32, 12, 24, '#3d3a38');
    R(x + 14, b - 16, 16, 16, '#2a2622');
  },
  gamma(x, b) {
    const cx = x + 26;
    for (let r = 0; r < 37; r++) {
      const w = Math.round(6 + r * 1.25);
      R(cx - w / 2, b - 37 + r, w, 1, r % 6 === 0 ? '#566630' : L.theme.winter ? '#e8eef2' : '#6b7a3a');
    }
    R(cx - 3, b - 39, 6, 2, '#3a2a1a');
    R(cx - 6, b - 15, 12, 15, '#1e140c');
    R(cx - 7, b - 16, 14, 1, '#4a3420');
    if (L.theme.dark) R(cx - 4, b - 9, 8, 9, Math.sin(L.t * 0.3) > 0 ? '#e8841e' : '#d8641a');
  },
  rowboat(x, b) {
    R(x, b - 8, 44, 2, '#5e3a1e');
    R(x + 1, b - 6, 42, 3, '#8e5a32');
    R(x + 3, b - 3, 38, 3, '#6a3e20');
    R(x + 6, b - 11, 30, 1, '#c8a878');
  },
  rod(x, b) {
    for (let i = 0; i < 26; i++) R(x + Math.round(i * 0.8), b - i, 1, 1, i % 6 === 5 ? '#a8904a' : '#d8c07a');
    // A fish on: the line stands slanting out, an empty line hangs straight down.
    for (let i = 0; i < 18; i++) R(x + 20 + i, b - 25 + Math.round(i * 1.3), 1, 1, '#f0f0f0');
  },
  pump(x, b) {
    R(x + 5, b - 18, 4, 18, '#3e5a3e'); R(x + 8, b - 18, 9, 2, '#3e5a3e');
    R(x + 1, b - 12, 4, 2, '#3e5a3e'); R(x + 3, b - 1, 8, 1, '#2a3a2a');
  },
  rock(x, b) {
    blob(x + 8, b - 5, 6, '#7d828a'); blob(x + 6, b - 7, 3, '#9aa0a8');
    if (L.theme.winter) R(x + 3, b - 11, 9, 2, '#f4f8fb');
  },
  bush(x, b) {
    blob(x + 8, b - 5, 6, '#3e6a34');
    blob(x + 5, b - 7, 4, '#4e8a3c');
    blob(x + 11, b - 6, 4, '#447a34');
  },
  tyrihjelm(x, b, e) {
    if (e && e.flat) {
      // Flattened by the stone: broken stalks lying in the furrow.
      blob(x + 8, b - 3, 5, '#2e4a28');
      R(x + 2, b - 3, 12, 1, '#2e5228');
      R(x + 4, b - 4, 2, 1, '#4a4ab0'); R(x + 10, b - 2, 2, 1, '#6a5ad0');
      return;
    }
    blob(x + 8, b - 6, 7, '#3e6a34');
    for (const [dx, h] of [[3, 16], [7, 20], [11, 15], [14, 12]]) {
      R(x + dx, b - h, 1, h - 4, '#2e5228');
      for (let i = 0; i < 5; i++) R(x + dx - 1, b - h + i * 2, 3, 1, i % 2 ? '#4a4ab0' : '#6a5ad0');
    }
  },
  boulder(x, b, e) {
    // The black furrow through the tyrihjelm.
    if (e.trail && e.trail.length) for (const t of e.trail) R(t.x - L.camX - 4, t.y - L.camY - 2, 8, 3, '#1e1a14');
    for (const d of e.debris || []) {
      const dx = d.x - L.camX, dy = d.y - L.camY;
      blob(dx, dy, Math.round(d.r), '#7d828a');
      R(dx + Math.cos(d.spin) * d.r * 0.5, dy + Math.sin(d.spin) * d.r * 0.5, 1, 1, '#4e5258');
    }
    // Bouncing down the mountain: a shadow stays on the ground below it.
    if (e.hop > 0) {
      const r = Math.max(4, 11 - e.hop * 0.4);
      R(x + 14 - r, b - 2, r * 2, 2, 'rgba(0,0,0,0.25)');
      b -= Math.round(e.hop);
    }
    blob(x + 14, b - 12, 12, '#7d828a');
    blob(x + 10, b - 16, 5, '#9aa0a8');
    const k = Math.floor((e.spin || 0) / 6) % 4;
    R(x + 8 + k * 3, b - 10, 6, 1, '#5a5e66'); R(x + 16 - k, b - 18 + k, 1, 6, '#5a5e66');
  },
  snowmobile(x, b) {
    R(x, b - 6, 22, 3, '#8a5a32'); R(x, b - 3, 22, 1, '#4a4a50'); R(x + 3, b - 12, 7, 6, '#6a4a32'); R(x + 12, b - 10, 6, 4, '#3a5a8a');
    R(x + 22, b - 4, 3, 1, '#4a4a50');
    R(x + 26, b - 10, 26, 6, '#e8b820'); R(x + 44, b - 14, 6, 4, '#bfe3f2');
    R(x + 30, b - 13, 10, 3, '#2a2a30'); R(x + 26, b - 4, 22, 4, '#2a2a30');
    R(x + 48, b - 2, 10, 2, '#4a4a50'); R(x + 57, b - 4, 1, 2, '#4a4a50');
  },
  snare(x, b) {
    R(x + 7, b - 14, 1, 14, '#5a3418'); R(x + 2, b - 14, 12, 1, '#5a3418');
    R(x + 5, b - 13, 1, 4, '#c8c0b0'); R(x + 4, b - 9, 3, 1, '#c8c0b0');
  },
  samiflag(x, b) {
    R(x + 1, b - 26, 2, 26, '#d8d0c0');
    blob(x + 2, b - 26, 1, '#e8c040');
    drawSamiFlag(x + 3, b - 24, L.t * 0.15 + x);
  },
  plaque(x, b, e) {
    const w = Math.round(e.label.length * 4.2) + 10;
    e.lx = x + L.camX + w / 2; e.ly = b + L.camY - 7; e.lsize = 4.4; e.lcolor = '#5a2a1a';
    R(x, b - 13, w, 13, '#5e3a1e');
    R(x + 1, b - 12, w - 2, 11, '#f2d9a0');
  },
  window(x, b) {
    R(x, b - 36, 36, 36, '#6a4428');
    R(x + 3, b - 33, 30, 30, '#9fd0f0');
    R(x + 3, b - 12, 30, 9, '#7fae6a');
    R(x + 17, b - 33, 2, 30, '#6a4428');
    R(x + 3, b - 19, 30, 2, '#6a4428');
    R(x - 2, b, 40, 3, '#8a5a32');
  },
  breads(x, b) {
    for (let i = 0; i < 4; i++) {
      const bx = x + 2 + i * 15;
      R(bx, b - 6, 12, 6, '#b8763a');
      R(bx + 1, b - 7, 10, 1, '#c88a48');
      R(bx + 3, b - 5, 1, 2, '#e8b878'); R(bx + 6, b - 5, 1, 2, '#e8b878'); R(bx + 9, b - 5, 1, 2, '#e8b878');
    }
  },
  kasse(x, b) {
    R(x + 2, b - 12, 14, 12, '#6d6a72');
    R(x + 4, b - 10, 10, 4, '#2a2a30');
    R(x + 5, b - 9, 6, 1, '#8ef08e');
    R(x, b - 2, 18, 2, '#4a4850');
  },
  doorway(x, b) {
    R(x, b - 24, 16, 24, '#5e3a1e');
    R(x + 2, b - 22, 12, 22, '#8a5a32');
    R(x + 4, b - 20, 8, 8, '#a8703e');
    R(x + 11, b - 11, 2, 2, '#e8c040');
  },
  atting(x, b) {
    R(x + 1, b - 16, 12, 16, '#8a5a32'); R(x, b - 13, 14, 2, '#4a4a4a'); R(x, b - 5, 14, 2, '#4a4a4a');
    R(x + 1, b - 17, 12, 1, '#a8784a'); R(x + 3, b - 19, 8, 2, '#7d828a');
  },
};

function drawDecor(e) {
  const fn = DECOR[e.kind];
  if (!fn) return;
  const x = e.type === 'goal' ? e.x : e.x;
  const b = e.type === 'goal' ? e.y + e.h : e.y;
  if (x - L.camX > VW + 60 || x - L.camX < -120) return;
  fn(x - L.camX, b - L.camY, e);
}

function drawBoat(e) {
  const x = e.x - L.camX, y = e.y - L.camY;
  if (e.rider && SPR.npcs[e.rider]) drawSprite(SPR.npcs[e.rider].idle, x + e.w - 22, y - 18, true);
  R(x, y, e.w, 2, '#5e3a1e');
  R(x + 1, y + 2, e.w - 2, 4, '#8e5a32');
  R(x + 3, y + 6, e.w - 6, 2, '#6a3e20');
  R(x + 2, y + 2, e.w - 4, 1, '#a8703e');
  R(x + Math.round(e.w / 3), y + 2, 2, 4, '#6a3e20');
  R(x + Math.round(e.w * 2 / 3), y + 2, 2, 4, '#6a3e20');
}

// The Norwegian flag: red, with a blue Nordic cross edged in white.
// Column/row bands follow the flag's 6:1:2:1:12 by 6:1:2:1:6 proportions, scaled down.
const NOR_RED = '#ba0c2f', NOR_WHITE = '#ffffff', NOR_BLUE = '#00205b';
function drawNorFlag(x, y, small, wavePh) {
  const cols = small ? [2, 1, 1, 1, 4] : [3, 1, 2, 1, 7];
  const rows = small ? [2, 1, 1, 1, 2] : [3, 1, 2, 1, 3];
  const colour = (ci, ri) => (ci === 2 || ri === 2) ? NOR_BLUE : (ci === 1 || ci === 3 || ri === 1 || ri === 3) ? NOR_WHITE : NOR_RED;
  let cx = 0;
  cols.forEach((cw, ci) => {
    for (let i = 0; i < cw; i++, cx++) {
      // The fly end ripples in the wind.
      const off = Math.round(Math.sin(wavePh + cx * 0.6) * (cx / (small ? 9 : 14)) * 1.4);
      let cy = 0;
      rows.forEach((rh, ri) => { R(x + cx, y + cy + off, 1, rh, colour(ci, ri)); cy += rh; });
    }
  });
}

// The Sámi flag: red | green | yellow | blue, with a ring that is blue over the
// red field and red over the blue field.
const SAMI = { red: '#d4202a', green: '#007a3d', yellow: '#ffce00', blue: '#0035ad' };
function drawSamiFlag(x, y, wavePh) {
  const W = 15, H = 10, cx = 6, cy = 4.5;
  for (let i = 0; i < W; i++) {
    const off = Math.round(Math.sin(wavePh + i * 0.6) * (i / W) * 1.4);
    const band = i < 5 ? SAMI.red : i === 5 ? SAMI.green : i === 6 ? SAMI.yellow : SAMI.blue;
    R(x + i, y + off, 1, H, band);
    for (let j = 0; j < H; j++) {
      const d = Math.hypot(i + 0.5 - cx - 0.5, j + 0.5 - cy - 0.5);
      if (d > 2.4 && d < 3.7 && i !== 5 && i !== 6) R(x + i, y + off + j, 1, 1, i < 5 ? SAMI.blue : SAMI.red);
    }
  }
}

function drawFlag(e) {
  const x = Math.round(e.x - L.camX), y = Math.round(e.y - L.camY);
  R(x + 1, y, 2, 24, '#d8d0c0');
  blob(x + 2, y, 1, '#e8c040');
  // Low on the pole until the checkpoint is reached, then hoisted to the top.
  const fy = y + 2 + Math.round((1 - e.up) * 12);
  drawNorFlag(x + 3, fy, false, L.t * 0.15);
}

// Cross-country skis: long wooden skis with the tips curled up the way he faces.
function drawSkis(e, cx, cy) {
  const f = e.face < 0 ? -1 : 1;
  const foot = Math.round(e.y + e.h - cy), mid = Math.round(e.x + e.w / 2 - cx);
  for (const [dx, dy] of [[-2, 0], [2, 1]]) {
    const x0 = mid - 13 + dx, y = foot - 1 + dy;
    R(x0, y, 26, 1, '#a86a32');
    R(x0, y + 1, 26, 1, '#6a4020');
    const tip = f > 0 ? x0 + 26 : x0 - 1;
    R(tip, y - 1, 1, 1, '#a86a32'); R(tip + f, y - 2, 1, 1, '#a86a32');
    R(mid - 2 + dx, y - 1, 4, 1, '#2a1f18');
  }
}
function drawSkiPoles(e, cx, cy, side) {
  const f = e.face < 0 ? -1 : 1;
  const hand = Math.round(e.y + 12 - cy), foot = Math.round(e.y + e.h - cy), mid = Math.round(e.x + e.w / 2 - cx);
  // One pole planted ahead, one trailing behind; draw the far one behind the body.
  const poles = side === 'back' ? [[-f * 6, -f * 9]] : [[f * 6, f * 3]];
  for (const [hx, bx] of poles) {
    const x0 = mid + hx, x1 = mid + bx;
    for (let i = 0; i <= foot - hand; i++) R(Math.round(x0 + (x1 - x0) * i / (foot - hand)), hand + i, 1, 1, '#3a3a40');
    R(x1 - 1, foot - 3, 3, 1, '#3a3a40');
    R(x0, hand - 1, 1, 2, '#c8402e');
  }
}

// ---------- drawing the level ----------
function humanFrame(set, b) {
  if (!b.onGround) return set.jump;
  if (Math.abs(b.vx) > 0.2) return set.walk[Math.floor(b.walkT / 7) % 4];
  return set.idle;
}

// Behind the labels: sky, decor (signs, buildings), tiles and water.
function drawLevelBack() {
  drawBackground();
  const cx = Math.round(L.camX), cy = Math.round(L.camY);
  for (const e of L.ents) if (e.type === 'decor') drawDecor(e);
  for (const e of L.ents) if (e.type === 'goal') drawDecor(e);
  g.drawImage(L.tileCanvas, cx, cy, VW, VH, 0, 0, VW, VH);
  drawWater();
}

// In front of the labels: boats, flags, items, people and animals, particles,
// weather and darkness.
function drawLevelFront() {
  const cx = Math.round(L.camX), cy = Math.round(L.camY);
  for (const e of L.ents) if (e.type === 'plat') drawBoat(e);
  for (const e of L.ents) if (e.type === 'flag') drawFlag(e);
  for (const e of L.ents) {
    if (e.type === 'item') {
      const img = SPR.items[(ITEM_INFO[e.kind] || {}).sprite || e.kind];
      const bob = Math.round(Math.sin(e.t * 0.08 + e.ph) * 2);
      drawSprite(img, e.x + 6 - img.width / 2 - cx, e.y + 6 - img.height / 2 + bob - cy);
    }
  }
  for (const e of L.ents) {
    if (e.type === 'npc') {
      if (e.skis) drawSkiPoles(e, cx, cy, 'back');
      drawSprite(SPR.npcs[e.id].idle, e.x - 2 - cx, e.y - 2 - cy, e.face < 0);
      if (e.skis) { drawSkis(e, cx, cy); drawSkiPoles(e, cx, cy, 'front'); }
      if (e.rifle) drawRifle(e, cx, cy);
    }
    if (e.type === 'enemy') {
      const frames = SPR.enemies[e.kind];
      const fr = frames[Math.floor(e.t / (e.kind === 'mygg' ? 3 : 10)) % frames.length];
      drawSprite(fr, e.x - cx, e.y - cy, e.dir < 0);
    }
  }
  const p = L.player;
  if (L.def.onDraw) L.def.onDraw(L, cx, cy);
  if (L.def.drawPlayer) L.def.drawPlayer(L, p, cx, cy);
  else if (!(p.inv > 0 && Math.floor(p.inv / 4) % 2)) {
    const set = SPR.players[game.charKey][L.theme.winter ? 'winter' : 'normal'];
    drawSprite(humanFrame(set, p), p.x - 3 - cx, p.y - 2 - cy, p.face < 0);
    if (p.carry) drawSprite(SPR.items[p.carry], p.x - 1 - cx, p.y - 13 - cy);
    // Collected bundles piled up in the arms (e.g. bjørkeris in chapter 6).
    const pile = L.def.carryPile && (L.counts[L.def.carryPile] || 0);
    // One sheaf of birch twigs held in the arms: tied at the hands, leafy end
    // fanning out behind, growing longer and bushier with every bundle.
    if (pile > 0) {
      const sway = Math.abs(p.vx) > 0.2 ? Math.round(Math.sin(p.walkT * 0.3)) : 0;
      const f = p.face, back = -f;
      const hx = Math.round(p.x + 5 + f * 3 - cx), hy = Math.round(p.y + 13 + sway - cy);
      const len = 6 + pile * 1.7, spread = 1 + pile * 0.7;
      const lx = hx + back * len, ly = hy - 2 - pile * 0.5;
      const stems = 3 + Math.min(pile, 7);
      for (let k = 0; k < stems; k++) {
        const ty = ly + (k / (stems - 1) - 0.5) * spread * 2;
        for (let t = 0; t <= 1; t += 1 / (len + 3)) {
          const x = hx + f * 3 + (lx - hx - f * 3) * t, y = hy + (ty - hy) * t;
          R(x, y, 1, 1, k % 3 ? '#e2dac6' : '#a89a80');
        }
      }
      const r = 2 + pile * 0.6;
      for (let k = 0; k < 4 + pile; k++) {
        const ox = back * (hash(k, 3) * r * 1.4 - r * 0.3), oy = (hash(k, 7) - 0.5) * spread * 2.4;
        blob(lx + ox, ly + oy, Math.max(1, Math.round(r * (0.45 + hash(k, 11) * 0.4))), ['#4e8a3c', '#5e9e46', '#6aae52', '#447a34'][k % 4]);
      }
      for (let k = 0; k < pile; k++) R(lx + back * hash(k, 13) * r, ly + (hash(k, 17) - 0.5) * spread * 2, 1, 1, '#8cc66a');
      R(hx - 1, hy - 2 - Math.round(pile * 0.3), 2, 4 + Math.round(pile * 0.6), '#b03a2e');
    }
  }
  if (L.theme.swarm) {
    for (let i = 0; i < 6; i++) {
      const a = L.t * 0.11 * (1 + i * 0.17) + i * 2;
      R(p.x + 5 + Math.cos(a) * (9 + i * 2) - cx, p.y + 2 + Math.sin(a * 1.3) * 7 - cy, 1, 1, '#1b1a22');
    }
  }
  for (const q of L.particles) R(q.x - cx, q.y - cy, q.s, q.s, q.c);
  if (L.theme.weather === 'rain') {
    g.fillStyle = 'rgba(200,215,235,0.55)';
    for (const d of L.rain) g.fillRect(Math.round(d.x - cx), Math.round(d.y - cy), 1, 4);
  }
  if (L.theme.weather === 'snow') {
    g.fillStyle = '#ffffff';
    for (const f of L.snow) g.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
  }
  drawDarkness();
}

// «Mål» over the goal once everything is collected (drawn crisp on the text layer).
function drawGoalLabel() {
  if (reqMissing().length || L.done) return;
  for (const e of L.ents) {
    if (e.type !== 'goal' || (e.state && e.state !== 'rest' && e.state !== 'push')) continue;
    const x = (e.x + e.w / 2 - L.camX) * S, y = (e.y - 6 - L.camY + Math.sin(L.t * 0.12) * 2) * S;
    font(6 * S, 'bold');
    sx.textAlign = 'center';
    sx.lineWidth = Math.max(2, S);
    sx.strokeStyle = 'rgba(20,22,30,0.9)';
    sx.strokeText('Mål', x, y);
    sx.fillStyle = '#ffe14a';
    sx.fillText('Mål', x, y);
    sx.textAlign = 'left';
  }
}

// ---------- hi-res text layer ----------
function font(px, style = 'bold', family = '"Trebuchet MS", Verdana, sans-serif') {
  sx.font = `${style} ${Math.round(px)}px ${family}`;
}
function wrap(text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (sx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function measureBubble(text, cx, topY) {
  const fs = Math.max(11, 5.2 * S);
  font(fs);
  const pad = fs * 0.55, lh = fs * 1.2;
  const lines = wrap(text, 130 * S);
  const w = Math.max(...lines.map(l => sx.measureText(l).width)) + pad * 2;
  const h = lines.length * lh + pad * 2 - (lh - fs);
  const x = clamp(cx - w / 2, 4, screen.width - w - 4);
  const y = topY - h - fs * 0.8;
  return { lines, fs, pad, lh, w, h, x, y, cx, tipY: topY };
}

// Lay out several bubbles so none overlap: each one that would cover an
// already-placed bubble is pushed up (or down if there is no room above);
// its tail stretches back to the speaker.
function drawBubbles(list) {
  const gap = 3 * S;
  const placed = [];
  const hits = b => placed.find(o => b.x < o.x + o.w + gap && b.x + b.w + gap > o.x && b.y < o.y + o.h + gap && b.y + b.h + gap > o.y);
  const bubbles = list.map(({ text, cx, topY }) => measureBubble(text, cx, topY))
    .sort((a, b) => b.tipY - a.tipY || a.cx - b.cx);
  for (const b of bubbles) {
    const startY = b.y;
    for (let tries = 0, o; (o = hits(b)) && tries < 12; tries++) b.y = o.y - b.h - gap;
    if (b.y < 4) {
      b.y = startY;
      for (let tries = 0, o; (o = hits(b)) && tries < 12; tries++) b.y = o.y + o.h + gap;
    }
    b.y = clamp(b.y, 4, screen.height - b.h - 4);
    placed.push(b);
  }
  // Tails first, bodies on top, so long tails pass behind other bubbles.
  for (const b of placed) renderBubble(b, 'tail');
  for (const b of placed) renderBubble(b, 'body');
}

function renderBubble(b, part) {
  const { lines, fs, pad, lh, w, h, x, y, cx, tipY } = b;
  sx.fillStyle = '#fffdf5';
  sx.strokeStyle = '#1b1a22';
  sx.lineWidth = Math.max(2, S * 0.6);
  const tx = clamp(cx, x + fs, x + w - fs);
  if (part === 'body') {
    sx.beginPath(); sx.roundRect(x, y, w, h, fs * 0.5); sx.fill(); sx.stroke();
    // Open the outline where this bubble's own tail joins it.
    sx.fillRect(tx - fs * 0.4 + 1, tipY > y + h ? y + h - sx.lineWidth : y, fs * 0.8 - 2, sx.lineWidth * 1.5);
    sx.fillStyle = '#1b1a22';
    sx.textAlign = 'left';
    sx.textBaseline = 'alphabetic';
    lines.forEach((l, i) => sx.fillText(l, x + pad, y + pad + fs * 0.85 + i * lh));
    return;
  }
  const below = tipY > y + h;
  const tip = below ? Math.max(y + h + fs * 0.6, tipY - fs * 0.2) : y - fs * 0.6;
  const base = below ? y + h - 1 : y + 1;
  const tipX = below && tip - base > fs ? clamp(cx, x, x + w) : tx;
  sx.beginPath();
  sx.moveTo(tx - fs * 0.4, base); sx.lineTo(tipX, tip); sx.lineTo(tx + fs * 0.4, base);
  sx.fill(); sx.stroke();
}

// Single bubble (kept for modes that draw one at a time).
function drawBubble(text, cx, topY) { drawBubbles([{ text, cx, topY }]); }

// Bubbles for every speaking entity in the current level.
// A hunting rifle held across the body (Morten in chapter 1): the stock under
// the back hand, the forestock resting in the front hand, the barrel pointing
// forward and a little up. Pixel coordinates are in the 16x24 sprite, facing right.
function drawRifle(e, cx, cy) {
  const flip = e.face < 0, ox = Math.round(e.x - 2 - cx), oy = Math.round(e.y - 2 - cy);
  const px = (x, y, w, h, c) => R(flip ? ox + 15 - x - w + 1 : ox + x, oy + y, w, h, c);
  const wood = '#8a5a2b', dark = '#5e3a1a', steel = '#33343c', shine = '#7c7f8c';
  px(0, 20, 1, 2, dark);           // butt plate
  px(1, 20, 5, 2, wood);           // stock
  px(1, 21, 4, 1, dark);
  px(6, 19, 2, 2, wood);           // wrist, rising to the action
  px(8, 19, 3, 1, steel);          // receiver
  px(9, 20, 1, 1, steel);          // trigger guard
  px(9, 18, 1, 1, steel);          // bolt handle
  px(11, 18, 3, 1, wood);          // forestock in the front hand
  px(11, 17, 3, 1, steel);         // barrel
  px(14, 16, 4, 1, steel);
  px(18, 15, 3, 1, steel);
  px(15, 16, 2, 1, shine);
  px(20, 14, 1, 1, steel);         // front sight
}

function drawEntityBubbles(ents, cx, cy) {
  // A speaker scrolled out of view (e.g. below the screen in the Frogger chapter)
  // would leave its bubble pinned to the edge with nobody under it.
  const onScreen = e => {
    const x = (e.x + e.w / 2 - cx) * S;
    return x > -8 * S && x < screen.width + 8 * S && e.y + e.h - cy > 0 && e.y - cy < VH;
  };
  drawBubbles(ents.filter(e => e && e.bubble && onScreen(e)).map(e => ({
    text: e.bubble.text, cx: (e.x + e.w / 2 - cx) * S, topY: (e.y - 2 - cy) * S,
  })));
}

// Labels on signs and buildings (positions set by the decor painters), drawn
// between the world's back and front layers; shx/shy: screen shake.
function drawLabels(shx, shy) {
  const cx = L.camX, cy = L.camY;
  for (const e of L.ents) {
    if (!e.label || e.lx == null) continue;
    const x = (e.lx - cx) * S + shx, y = (e.ly - cy) * S + shy;
    if (x < -200 || x > screen.width + 200) continue;
    font((e.lsize || 4.6) * S);
    sx.fillStyle = e.lcolor || '#fff6dc';
    sx.textAlign = 'center';
    sx.textBaseline = 'middle';
    sx.fillText(e.label, x, y);
  }
  sx.textAlign = 'left';
  sx.textBaseline = 'alphabetic';
}

function drawLevelText() {
  const cx = L.camX, cy = L.camY;
  for (const e of L.ents) {
    if (e.type !== 'door' || !e.near || L.fade) continue;
    const text = e.to === 'main' ? '↓ Gå ut' : '↓ Gå inn';
    font(5 * S);
    sx.textAlign = 'center';
    sx.textBaseline = 'middle';
    const x = (e.x + e.w / 2 - cx) * S, y = (e.y - 6 - cy) * S;
    sx.fillStyle = 'rgba(20,22,30,0.75)';
    const w = sx.measureText(text).width + 6 * S;
    sx.beginPath(); sx.roundRect(x - w / 2, y - 4.5 * S, w, 9 * S, 2 * S); sx.fill();
    sx.fillStyle = '#ffe14a';
    sx.fillText(text, x, y + S * 0.3);
  }
  sx.textAlign = 'left';
  sx.textBaseline = 'alphabetic';
  for (const f of L.floats) {
    font(5 * S);
    sx.globalAlpha = Math.min(1, f.t / 20);
    sx.fillStyle = '#1b1a22';
    sx.fillText(f.text, (f.x - cx) * S - sx.measureText(f.text).width / 2 + S * 0.5, (f.y - cy) * S + S * 0.5);
    sx.fillStyle = f.color;
    sx.fillText(f.text, (f.x - cx) * S - sx.measureText(f.text).width / 2, (f.y - cy) * S);
    sx.globalAlpha = 1;
  }
  drawGoalLabel();
  // One layout pass for every speaker, so no two bubbles overlap.
  drawEntityBubbles([...L.ents, ...(L.def.speakers ? L.def.speakers(L) : []), L.player], cx, cy);
  drawHUD();
  if (L.def.onDrawText) L.def.onDrawText(L);
  if (L.caption) drawCaption();
}

function drawCaption() {
  const c = L.caption;
  const fs = Math.max(12, 5.4 * S);
  font(fs, 'italic', 'Georgia, serif');
  // Narrower when the touch pads overlap the bottom corners (16:9 phones).
  const w = Math.min(270 * S, screen.width - 2 * touchOverlap);
  const lines = wrap(c.text, w - 20 * S);
  const lh = fs * 1.3, h = lines.length * lh + fs;
  const x = (screen.width - w) / 2, y = screen.height - h - 8 * S;
  sx.globalAlpha = Math.min(1, c.t / 30, (c.max - c.t) / 15);
  sx.fillStyle = 'rgba(20,22,30,0.82)';
  sx.beginPath(); sx.roundRect(x, y, w, h, 6 * S / 3); sx.fill();
  sx.fillStyle = '#f3ead2';
  sx.textAlign = 'center';
  lines.forEach((l, i) => sx.fillText(l, screen.width / 2, y + fs * 1.25 + i * lh));
  sx.textAlign = 'left';
  sx.globalAlpha = 1;
}

// White HUD text needs a dark edge on light indoor walls (the bakery).
function hudOutline(text, x, y) {
  if (!L.theme || !L.theme.indoor) return;
  sx.lineWidth = Math.max(2, S * 0.9);
  sx.lineJoin = 'round';
  sx.strokeStyle = 'rgba(20,22,30,0.6)';
  sx.strokeText(text, x, y);
}

function drawHUD() {
  const p = L.player;
  sx.imageSmoothingEnabled = false;
  const hs = S * 1.5;
  for (let i = 0; i < 3; i++) {
    sx.drawImage(SPR.items[i < p.hearts ? 'heart' : 'heartEmpty'], (5 + i * 10) * S, 5 * S, 7 * hs, 6 * hs);
  }
  let x = 42 * S;
  const req = L.def.req || {};
  const shown = new Set([...Object.keys(req), ...Object.keys(L.counts)]);
  for (const k of shown) {
    const img = SPR.items[(ITEM_INFO[k] || {}).sprite || k];
    if (!img) continue;
    const sc = S * Math.min(1, 10 / img.height);
    sx.drawImage(img, x, 5 * S + (10 * S - img.height * sc) / 2, img.width * sc, img.height * sc);
    x += img.width * sc + 2 * S;
    const n = L.counts[k] || 0;
    const fmt = (ITEM_INFO[k] || {}).fmt;
    const txt = fmt ? `${fmt(n)} / ${fmt(req[k] || 0)} kg` : req[k] ? `${n}/${req[k]}` : `${n}`;
    font(5.5 * S);
    sx.fillStyle = '#1b1a22';
    sx.fillText(txt, x + S * 0.5, 13 * S + S * 0.5);
    hudOutline(txt, x, 13 * S);
    sx.fillStyle = req[k] && n >= req[k] ? '#c8f0a0' : '#ffffff';
    sx.fillText(txt, x, 13 * S);
    x += sx.measureText(txt).width + 7 * S;
  }
  font(4.8 * S, 'italic', 'Georgia, serif');
  sx.textAlign = 'right';
  sx.fillStyle = 'rgba(20,22,30,0.6)';
  sx.fillText(`${game.levelIndex + 1}. ${L.def.title}`, screen.width - 5 * S + S * 0.5, 12 * S + S * 0.5);
  hudOutline(`${game.levelIndex + 1}. ${L.def.title}`, screen.width - 5 * S, 12 * S);
  sx.fillStyle = '#ffffff';
  sx.fillText(`${game.levelIndex + 1}. ${L.def.title}`, screen.width - 5 * S, 12 * S);
  sx.textAlign = 'left';
  drawLiveScore(21 * S);
}

// ---------- cards & menus ----------
function drawCrawl(card, footer) {
  sx.fillStyle = 'rgba(10,12,20,0.8)';
  sx.fillRect(0, 0, screen.width, screen.height);
  const w = Math.min(screen.width * 0.72, 230 * S), x = (screen.width - w) / 2;
  const layout = layoutCard({ ...card, crawl: true }, w, 6.6 * S);
  // Scroll from just below the screen until the last line sits near the bottom.
  game.crawlMax = Math.max(1, (layout.h + screen.height * 0.22) / S);
  let y = screen.height - game.crawlScroll * S;
  for (const item of layout.items) {
    if (y + item.lh > -20 && y < screen.height + 20 && item.text) {
      font(item.fs, item.style, item.family);
      sx.textAlign = item.center ? 'center' : 'left';
      const tx = item.center ? screen.width / 2 : x;
      sx.fillStyle = 'rgba(0,0,0,0.6)';
      sx.fillText(item.text, tx + S * 0.5, y + item.fs + S * 0.5);
      sx.fillStyle = item.crawlColor || '#f3ead2';
      sx.fillText(item.text, tx, y + item.fs);
    }
    y += item.lh;
  }
  // Soft fade where the text enters and leaves.
  const fadeH = screen.height * 0.22;
  let gr = sx.createLinearGradient(0, 0, 0, fadeH);
  gr.addColorStop(0, 'rgba(10,12,20,1)'); gr.addColorStop(1, 'rgba(10,12,20,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, screen.width, fadeH);
  gr = sx.createLinearGradient(0, screen.height - fadeH * 0.6, 0, screen.height);
  gr.addColorStop(0, 'rgba(10,12,20,0)'); gr.addColorStop(1, 'rgba(10,12,20,1)');
  sx.fillStyle = gr; sx.fillRect(0, screen.height - fadeH * 0.6, screen.width, fadeH * 0.6);
  sx.textAlign = 'center';
  font(4.4 * S, 'bold');
  const done = game.crawlScroll >= game.crawlMax;
  sx.fillStyle = done ? (Math.floor(game.t / 30) % 2 ? '#f3ead2' : '#c8bfa6') : 'rgba(200,191,166,0.7)';
  const skip = byInput('Hold ▲ / mellomrom for å spole · Enter for å hoppe over', 'Hold A for å spole · trykk på skjermen for å hoppe over');
  sx.fillText(done ? byInput(footer || 'Trykk Enter', 'Trykk A eller på skjermen for å fortsette') : skip, screen.width / 2, screen.height - 6 * S);
  sx.textAlign = 'left';
}

function drawCard(card, footer, still) {
  if (game.crawl && !still) return drawCrawl(card, footer);
  sx.fillStyle = 'rgba(14,17,26,0.72)';
  sx.fillRect(0, 0, screen.width, screen.height);
  const w = Math.min(screen.width * 0.86, 300 * S), x = (screen.width - w) / 2;
  const pad = 12 * S;
  // Shrink the text until everything fits on the panel.
  let fs = 6.2 * S, layout;
  for (; fs > 6; fs *= 0.92) {
    layout = layoutCard(card, w - pad * 2, fs);
    if (layout.h + pad * 2 < screen.height * 0.92) break;
  }
  const h = layout.h + pad * 2, y = (screen.height - h) / 2;
  sx.fillStyle = '#f3ead2';
  sx.strokeStyle = '#7a5a3a';
  sx.lineWidth = 2 * S / 2;
  sx.beginPath(); sx.roundRect(x, y, w, h, 4 * S); sx.fill(); sx.stroke();
  let cy = y + pad;
  for (const item of layout.items) {
    font(item.fs, item.style, item.family);
    sx.fillStyle = item.color;
    sx.textAlign = item.center ? 'center' : 'left';
    sx.fillText(item.text, item.center ? screen.width / 2 : x + pad, cy + item.fs);
    cy += item.lh;
  }
  sx.textAlign = 'center';
  font(4.6 * S, 'bold');
  sx.fillStyle = Math.floor(game.t / 30) % 2 ? '#f3ead2' : '#c8bfa6';
  sx.fillText(footer || byInput('Trykk Enter / mellomrom', 'Trykk A'), screen.width / 2, Math.min(screen.height - 4 * S, y + h + 9 * S));
  sx.textAlign = 'left';
}

function layoutCard(card, maxW, fs) {
  const items = [];
  const crawlColors = { '#9a7a55': '#d8b878', '#3a2a1a': '#fff6dc', '#2a2018': '#f3ead2', '#5a3a22': '#e8d0a8', '#2f5a3a': '#bfe0a0', '#7a6a55': '#c8bfa6' };
  const push = (text, size, style, family, color, center, gap = 1.3) => items.push({ text, fs: size, style, family, color, center, lh: size * gap, crawlColor: card.crawl ? crawlColors[color] : null });
  const serif = 'Georgia, serif';
  if (card.kicker) push(card.kicker.toUpperCase(), fs * 0.7, 'bold', serif, '#9a7a55', true, 1.6);
  push(card.title, fs * 1.6, 'bold', serif, '#3a2a1a', true, 1.6);
  for (const para of card.paras || []) {
    font(fs, '', serif);
    for (const l of wrap(para, maxW)) push(l, fs, '', serif, '#2a2018', false);
    items.push({ text: '', fs, lh: fs * 0.6, color: '#000' });
  }
  if (card.verse) {
    if (card.verseNote) push(card.verseNote.toUpperCase(), fs * 0.6, 'bold', serif, '#9a7a55', true, 1.6);
    for (const l of card.verse) push(l, fs * 0.95, 'italic', serif, '#5a3a22', true, 1.35);
    items.push({ text: '', fs, lh: fs * 0.6, color: '#000' });
  }
  if (card.note) push(card.note, fs * 0.8, 'italic', serif, '#7a6a55', true, 1.4);
  if (card.hint) {
    font(fs * 0.95, 'bold', serif);
    for (const l of wrap('Mål: ' + card.hint, maxW)) push(l, fs * 0.95, 'bold', serif, '#2f5a3a', false);
  }
  return { items, h: items.reduce((s, i) => s + i.lh, 0) };
}

// A static summer backdrop for title/select screens.
const menuLevel = { theme: THEMES.road, bg: makeBackground(THEMES.road, 3) };
function drawMenuBackdrop() {
  const saved = L;
  L = { theme: menuLevel.theme, bg: menuLevel.bg, camX: game.t * 0.6, camY: 0, h: 12, t: game.t };
  drawBackground();
  R(0, 150, VW, 30, '#6ea043');
  R(0, 150, VW, 1, '#8cc05a');
  L = saved;
}

const GAME_VERSION = 'dev';  // replaced with the commit by the deploy
function drawTitle() {
  drawMenuBackdrop();
  sx.drawImage(view, 0, 0, screen.width, screen.height);
  sx.fillStyle = 'rgba(14,17,26,0.35)';
  sx.fillRect(0, 0, screen.width, screen.height);
  sx.textAlign = 'center';
  font(18 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#1b1a22';
  sx.fillText('Godfisktjønna', screen.width / 2 + S, 66 * S + S);
  sx.fillStyle = '#fff6dc';
  sx.fillText('Godfisktjønna', screen.width / 2, 66 * S);
  font(6 * S, 'italic', 'Georgia, serif');
  sx.fillText('Et spill etter fortellingen «Barndommens sommerparadis» av Ingjald', screen.width / 2, 88 * S);
  font(6 * S, 'bold');
  sx.fillStyle = Math.floor(game.t / 30) % 2 ? '#ffffff' : '#ffe14a';
  sx.fillText(byInput('Trykk Enter for å starte', 'Trykk på skjermen for å starte'), screen.width / 2, 130 * S);
  font(4.4 * S, '');
  sx.fillStyle = '#e8e4d8';
  sx.fillText(byInput('← →  gå   ·   mellomrom / ↑  hopp   ·   Esc  pause   ·   M  lyd av/på   ·   T  toppliste', 'Venstre tommel styrer  ·  høyre tommel hopper (A)  ·  🏆 toppliste'), screen.width / 2, 170 * S);
  font(3.2 * S, '');
  sx.fillStyle = 'rgba(232,228,216,0.5)';
  sx.textAlign = 'right';
  sx.fillText(GAME_VERSION, screen.width - 3 * S, screen.height - 3 * S);
  sx.textAlign = 'center';
  if (isTouch() && iosBrowser()) {
    font(4.4 * S, 'italic', 'Georgia, serif');
    sx.fillStyle = '#ffe9a0';
    sx.fillText('Tips: trykk Del-knappen og «Legg til på Hjem-skjerm» for å spille i fullskjerm', screen.width / 2, 150 * S);
  }
  sx.textAlign = 'left';
}

// The three character cards, kept clear of touch pads that overlap the picture.
function selectColumns() {
  const x0 = touchOverlap;
  return { x0, colW: (screen.width - 2 * x0) / 3 };
}

function drawSelect() {
  drawMenuBackdrop();
  sx.drawImage(view, 0, 0, screen.width, screen.height);
  sx.fillStyle = 'rgba(14,17,26,0.55)';
  sx.fillRect(0, 0, screen.width, screen.height);
  sx.textAlign = 'center';
  font(10 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#fff6dc';
  sx.fillText('Velg din Ingjald', screen.width / 2, 22 * S);
  const { x0, colW } = selectColumns();
  sx.imageSmoothingEnabled = false;
  CHAR_KEYS.forEach((k, i) => {
    const def = CHARACTERS[k], set = SPR.players[k].normal;
    const cx = x0 + colW * i + colW / 2, sel = i === game.sel;
    const pw = colW * 0.86, px = cx - pw / 2, py = 32 * S, ph = 130 * S;
    sx.fillStyle = sel ? 'rgba(243,234,210,0.95)' : 'rgba(243,234,210,0.45)';
    sx.strokeStyle = sel ? '#ffe14a' : 'rgba(0,0,0,0)';
    sx.lineWidth = 2 * S / 2;
    sx.beginPath(); sx.roundRect(px, py, pw, ph, 4 * S); sx.fill(); sx.stroke();
    const k5 = Math.floor(Math.min(pw / 16 * 0.55, 3.4 * S));
    const img = sel ? set.walk[Math.floor(game.t / 8) % 4] : set.idle;
    const bob = sel ? 0 : 0;
    sx.drawImage(img, cx - 8 * k5, py + 10 * S + bob, 16 * k5, 24 * k5);
    font(7 * S, 'bold', 'Georgia, serif');
    sx.fillStyle = '#3a2a1a';
    sx.fillText(def.name, cx, py + 10 * S + 24 * k5 + 12 * S);
    font(4.6 * S, 'italic', 'Georgia, serif');
    const qw = sx.measureText(def.quote).width;
    if (qw > pw * 0.94) font(4.6 * S * pw * 0.94 / qw, 'italic', 'Georgia, serif');
    sx.fillStyle = '#5a4a3a';
    sx.fillText(def.quote, cx, py + 10 * S + 24 * k5 + 22 * S);
  });
  font(5 * S, 'bold');
  sx.fillStyle = Math.floor(game.t / 30) % 2 ? '#ffffff' : '#ffe14a';
  sx.fillText(byInput('← →  velg   ·   Enter  start', 'Trykk på en figur for å velge  ·  trykk igjen eller A for å starte'), screen.width / 2, 174 * S);
  sx.textAlign = 'left';
}

function render() {
  sx.imageSmoothingEnabled = false;
  if (game.state === 'title') return drawTitle();
  if (game.state === 'select') return drawSelect();
  if (game.state === 'boards') return drawBoards();
  if (game.state === 'name') return drawNameScreen();
  if (game.state === 'map') {
    drawMapScreen();
    sx.drawImage(view, 0, 0, screen.width, screen.height);
    return drawMapText();
  }
  if (game.state === 'end') {
    drawMenuBackdrop();
    sx.drawImage(view, 0, 0, screen.width, screen.height);
    return drawCard(game.card, byInput('Trykk Enter for å gå til tittelskjermen', 'Trykk A for å gå til tittelskjermen'));
  }
  if (L.mode) MODES[L.mode].draw(); else drawLevelBack();
  let shx = 0, shy = 0;
  if (L.shake > 0 && game.state === 'play') {
    L.shake--;
    shx = Math.round((Math.random() - 0.5) * Math.min(6, L.shake / 3)) * S;
    shy = Math.round((Math.random() - 0.5) * Math.min(6, L.shake / 3)) * S;
  }
  sx.fillStyle = '#000';
  if (shx || shy) sx.fillRect(0, 0, screen.width, screen.height);
  sx.drawImage(view, shx, shy, screen.width, screen.height);
  if (!L.mode) {
    if (game.state === 'play' || game.state === 'pause') drawLabels(shx, shy);
    foreCtx.clearRect(0, 0, VW, VH);
    g = foreCtx;
    try { drawLevelFront(); } finally { g = viewCtx; }
    sx.drawImage(fore, shx, shy, screen.width, screen.height);
  }
  if (game.state === 'play' || game.state === 'pause') {
    if (L.mode && MODES[L.mode].drawText) MODES[L.mode].drawText(); else drawLevelText();
  }
  if (L.fade) {
    sx.fillStyle = `rgba(0,0,0,${1 - Math.abs(15 - L.fade.t) / 15})`;
    sx.fillRect(0, 0, screen.width, screen.height);
  }
  if (game.state === 'intro') drawCard(game.card, byInput('Trykk Enter / mellomrom for å spille', 'Trykk A for å spille'));
  if (game.state === 'outro') drawCard(game.card);
  if (game.state === 'score') drawScore();
  if (game.state === 'pause') {
    if (isTouch()) drawPauseMenu();
    else drawCard({ title: 'Pause', paras: ['Enter: fortsett   ·   Esc: tilbake til tittelskjermen'] }, ' ', true);
  }
}

// ---------- touch pause menu ----------
// No Esc or M on a phone, so the pause card gets real buttons; taps are matched
// against the rectangles drawn last frame (in 0..1 screen coordinates).
// Opened from the home screen (manifest.webmanifest): no browser bars to hide.
const standalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
// iPhone Safari has no fullscreen for pages; adding to the home screen is the way.
const iosBrowser = () => /iPhone|iPod/.test(navigator.userAgent) && !standalone();
function canFullscreen() { const el = document.documentElement; return !!(el.requestFullscreen || el.webkitRequestFullscreen); }
function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function toggleFullscreen() {
  if (isFullscreen()) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  const o = window.screen.orientation; // `screen` is our canvas
  Promise.resolve(req.call(el)).then(() => o && o.lock && o.lock('landscape')).catch(() => {});
}
function pauseButtons() {
  const b = [
    { text: 'Fortsett', act: () => setState('play'), main: true },
    { text: muted ? 'Lyd: av' : 'Lyd: på', act: () => { muted = !muted; music.apply(); } },
  ];
  // Fullscreen needs a finger-up to be allowed on phones, so it acts on pointerup.
  if (canFullscreen()) b.push({ text: isFullscreen() ? 'Avslutt fullskjerm' : 'Fullskjerm', act: toggleFullscreen, onUp: true });
  b.push({ text: 'Til tittelskjermen', act: () => setState('title') });
  return b;
}
function pauseHit(t) {
  return (game.pauseRects || []).find(r => t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h);
}
function pauseTap(t) {
  const hit = pauseHit(t);
  if (hit && !hit.onUp) hit.act();
}
screen.addEventListener('pointerup', e => {
  if (game.state !== 'pause' || !isTouch()) return;
  const r = screen.getBoundingClientRect();
  const hit = pauseHit({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  if (hit && hit.onUp) hit.act();
});
function drawPauseMenu() {
  sx.fillStyle = 'rgba(14,17,26,0.72)';
  sx.fillRect(0, 0, screen.width, screen.height);
  const btns = pauseButtons();
  const bw = 100 * S, bh = 22 * S, gap = 6 * S, cols = 2, rows = Math.ceil(btns.length / cols);
  const w = bw * cols + gap * (cols + 1) + 8 * S, h = 30 * S + rows * (bh + gap) + 4 * S;
  const x = (screen.width - w) / 2, y = (screen.height - h) / 2;
  sx.fillStyle = '#f3ead2';
  sx.strokeStyle = '#7a5a3a';
  sx.lineWidth = S;
  sx.beginPath(); sx.roundRect(x, y, w, h, 4 * S); sx.fill(); sx.stroke();
  sx.textAlign = 'center';
  font(10 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#3a2a1a';
  sx.fillText('Pause', screen.width / 2, y + 18 * S);
  game.pauseRects = btns.map((b, i) => {
    const bx = x + 4 * S + gap + (i % cols) * (bw + gap), by = y + 28 * S + Math.floor(i / cols) * (bh + gap);
    sx.fillStyle = b.main ? '#c8323c' : '#e2d6b8';
    sx.strokeStyle = b.main ? '#7a1a20' : '#a88a64';
    sx.beginPath(); sx.roundRect(bx, by, bw, bh, 3 * S); sx.fill(); sx.stroke();
    font(7 * S, 'bold');
    sx.fillStyle = b.main ? '#fff6dc' : '#3a2a1a';
    sx.fillText(b.text, bx + bw / 2, by + bh / 2 + 2.5 * S);
    return { x: bx / screen.width, y: by / screen.height, w: bw / screen.width, h: bh / screen.height, act: b.act, onUp: b.onUp };
  });
  sx.textAlign = 'left';
}
