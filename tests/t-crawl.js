const ev = require('./harness')('?level=1&crawl');
console.log(ev(`
  const out = [];
  for (let i = 0; i < 30; i++) { step(); pressed.clear(); }
  render();
  out.push('state ' + game.state + ' scroll ' + game.crawlScroll.toFixed(0) + '/' + game.crawlMax.toFixed(0));
  pressed.add('ok'); step(); pressed.clear(); render();
  out.push('after 1st Enter: ' + game.state + ' scroll ' + game.crawlScroll.toFixed(0) + '/' + game.crawlMax.toFixed(0));
  pressed.add('ok'); step(); pressed.clear();
  out.push('after 2nd Enter: ' + game.state);
  out.join(' | ');
`));
