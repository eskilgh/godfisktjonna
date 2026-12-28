const fs = require('fs'), vm = require('vm');
const ctxStub = new Proxy({}, { get: (t, k) => k === 'createImageData' ? ((w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })) : k === 'measureText' ? (s => ({ width: String(s).length * 5 })) : (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => (t[k] = v, true) });
const mkCanvas = () => ({ width: 0, height: 0, getContext: () => ctxStub, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) });
let rafCb = null;
const sandbox = {
  console, Math, performance: { now: () => 0 }, innerWidth: 960, innerHeight: 540,
  document: { getElementById: mkCanvas, createElement: mkCanvas, querySelectorAll: () => [] },
  addEventListener() {}, requestAnimationFrame: cb => { rafCb = cb; }, location: { search: process.argv[2] || '?level=1&play' },
  URLSearchParams, window: {},
};
vm.createContext(sandbox);
for (const f of [...fs.readFileSync(__dirname + '/../game/index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) vm.runInContext(fs.readFileSync('game/' + f, 'utf8'), sandbox, { filename: f });
vm.runInContext(`
  let maxX = 0, log = [];
  for (let i = 0; i < 60 * 240; i++) {
    keys.right = true;
    keys.jump = (i % 40) < 20;
    if (i % 40 === 0) pressed.add('jump');
    if (game.state === 'outro') { log.push('OUTRO at frame ' + i); break; }
    step(); render(); pressed.clear();
    if (L.player.x > maxX) maxX = L.player.x;
    if (L.player.bubble && L.player.bubble.t === 100 + L.player.bubble.text.length * 3 - 1) log.push(i + ' say ' + L.player.bubble.text);
  }
  log.push('maxX tile ' + Math.floor(maxX / 16) + ' counts ' + JSON.stringify(L.counts) + ' state ' + game.state + ' hearts ' + L.player.hearts);
  console.log(log.join(String.fromCharCode(10)));
`, sandbox);
