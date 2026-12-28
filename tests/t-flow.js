const ev = require('./harness')('');
console.log(ev(`
  const seen = [game.state];
  const press = k => { pressed.add(k); step(); pressed.clear(); for (let i = 0; i < 40; i++) { step(); pressed.clear(); } seen.push(game.state); };
  press('ok');            // title -> select
  press('right');         // choose syttitall
  press('ok');            // select -> map (route animating)
  for (let i = 0; i < 300; i++) { step(); pressed.clear(); }
  press('ok');            // map -> intro card
  press('ok');            // intro: skip to the end of the scrolling text
  press('ok');            // intro -> play
  seen.join(' > ') + ' | char ' + game.charKey + ' | level ' + L.def.id;
`));
