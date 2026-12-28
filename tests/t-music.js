const fs = require('fs'), vm = require('vm');
let src = fs.readFileSync('tests/harness.js', 'utf8').replace("URLSearchParams, window: {},", `URLSearchParams, window: {},
    Audio: class { constructor(f) { this.src = f; this.paused = true; this.ended = false; this.currentTime = 0; } play() { this.paused = false; log.push('play ' + this.src.split('/').pop()); return Promise.resolve(); } pause() { if (!this.paused) log.push('pause ' + this.src.split('/').pop()); this.paused = true; } },
    log,`).replace('module.exports = function load(search) {', 'const log = [];\nmodule.exports = function load(search) {').replace('return code =>', 'load.log = log;\n  return code =>');
fs.writeFileSync('tests/harness-audio.js', src);
const load = require('./harness-audio');
const ev = load('?level=9');
console.log(ev(`
  const steps = n => { for (let i = 0; i < n; i++) { step(); pressed.clear(); } };
  steps(5);
  const out = ['before key: ' + music.current + ' unlocked=' + music.unlocked];
  audioInit(); steps(2);
  out.push('intro L9: ' + music.current);
  steps(25); pressed.add('ok'); steps(2); pressed.add('ok'); steps(5);
  out.push('play L9: ' + music.current);
  const goal = L.ents.find(e => e.type === 'goal');
  L.counts.rype = 4;
  Object.assign(L.player, { x: goal.x + 4, y: goal.y + goal.h - L.player.h });
  steps(3);
  out.push('goal reached: ' + music.current + ' done=' + L.done);
  steps(260);
  out.push('state ' + game.state + ': ' + music.current);
  pressed.add('mute'); steps(1);
  out.push('muted: ' + muted);
  out.join(' | ');
`));
console.log(load.log.join(', '));
