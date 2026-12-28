const load = require('./harness');
for (let i = 1; i <= 9; i++) {
  const ev = load(`?level=${i}&play`);
  console.log(ev(`(() => {
    const bad = [];
    if (!L.areas) return 'L: (' + L.mode + ' mode – no tile entities)';
    for (const [name, a] of Object.entries(L.areas)) {
      useArea(name);
      for (const e of L.ents) {
        const cx = Math.floor((e.x + (e.w || 0) / 2) / 16), cy = Math.floor((e.y + (e.h || 0) / 2) / 16);
        if (['item', 'enemy', 'npc', 'flag', 'goal'].includes(e.type) && isSolid(cx, cy)) bad.push(e.type + ':' + (e.kind || e.id) + ' inside solid at ' + cx + ',' + cy);
        if (['npc', 'flag', 'goal'].includes(e.type) || (e.type === 'enemy' && (e.kind === 'lemen' || e.kind === 'rev'))) {
          const fy = Math.floor((e.y + e.h + 1) / 16);
          const ok = [0.2, 0.5, 0.8].some(f => { const t = tileAt(Math.floor((e.x + e.w * f) / 16), fy); return SOLID.has(t) || t === '='; });
          if (!ok) bad.push(e.type + ':' + (e.kind || e.id) + ' floating at tile ' + Math.floor(e.x / 16) + ',' + fy);
        }
      }
    }
    useArea('main');
    return 'L${i}: ' + (bad.length ? bad.join('; ') : 'ok') + '  items: ' + JSON.stringify(Object.values(L.areas).flatMap(a => a.ents).filter(e => e.type === 'item').reduce((m, e) => (m[e.kind] = (m[e.kind] || 0) + 1, m), {})) + ' req: ' + JSON.stringify(L.def.req || {});
  })()`));
}
