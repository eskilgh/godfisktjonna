const ev = require('./harness')('?level=3&play');
const res = ev(`
  (() => {
    const log = [];
    let frames = 0, prevState = '';
    const F = () => L.F;
    for (; frames < 60 * 600 && game.state === 'play'; frames++) {
      const f = F();
      // Bot: charge to ~0.6 power, reel in bursts, strike on bite, release on surges.
      keys.jump = false;
      if (f.state === 'ready') pressed.add('jump'), keys.jump = true;
      else if (f.state === 'charge') keys.jump = f.power < 0.55 + (frames % 7) * 0.05;
      else if (f.state === 'water') keys.jump = f.lure.y > 140 && (frames % 120) < 70;
      else if (f.state === 'bite') { if (f.st === 14) pressed.add('jump'); keys.jump = f.st >= 14; }
      else if (f.state === 'fight') keys.jump = !(f.warn > 0 || f.surge > 0);
      step();
      pressed.clear();
      if (f.state !== prevState) { if (['fight','land','lost'].includes(f.state)) log.push(frames + ':' + f.state + (f.state==='land' ? '(' + f.landing.grams + 'g)' : '')); prevState = f.state; }
    }
    return { frames, secs: (frames/60).toFixed(0), state: game.state, fisk: L.counts.fisk, done: L.done, hist: L.F.history.join(','), hearts: L.player.hearts, log: log.join(' ') };
  })()
`);
console.log(res);
