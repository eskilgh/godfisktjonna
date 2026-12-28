const load = require('./harness-audio');
const ev = load('?level=8&play&dusk=1');
console.log(ev(`
  audioInit();
  const rates = [];
  for (const frac of [1, 0.75, 0.5, 0.25, 0.02]) { L.timer = Math.round(L.timerMax * frac); step(); pressed.clear(); rates.push(frac + ':' + music.get('main').playbackRate.toFixed(2)); }
  rates.join('  ');
`));
