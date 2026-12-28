// Loads the game into a stub DOM; exports helpers for scripted tests.
const fs = require('fs'), vm = require('vm');
const ctxStub = new Proxy({}, { get: (t, k) => k === 'createImageData' ? ((w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })) : k === 'measureText' ? (s => ({ width: String(s).length * 5 })) : (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => (t[k] = v, true) });
const mkCanvas = () => ({ width: 0, height: 0, getContext: () => ctxStub, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) });

module.exports = function load(search) {
  const sandbox = {
    console, Math, JSON, performance: { now: () => 0 }, innerWidth: 960, innerHeight: 540,
    document: { getElementById: mkCanvas, createElement: mkCanvas, querySelectorAll: () => [] },
    addEventListener() {}, requestAnimationFrame() {}, location: { search },
    URLSearchParams, window: {},
  };
  vm.createContext(sandbox);
  for (const f of [...fs.readFileSync(__dirname + '/../game/index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) {
    vm.runInContext(fs.readFileSync(__dirname + '/../game/' + f, 'utf8'), sandbox, { filename: f });
  }
  vm.runInContext(`
    SFX.talk = () => {};
    var run = (n, r, j) => {
      for (let i = 0; i < n; i++) {
        keys.right = r > 0; keys.left = r < 0; keys.jump = !!j;
        if (j && i === 0) pressed.add('jump');
        updateLevel();
        pressed.clear();
      }
    };
  `, sandbox);
  return code => vm.runInContext(code, sandbox);
};
