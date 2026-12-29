'use strict';
// Chapter map: shown before each chapter. Real geography baked from
// OpenStreetMap (mapdata.js); place names checked against Kartverket.

const PLACES = {
  steinkjer: { name: 'Steinkjer', lat: 64.0152, lon: 11.4957, kind: 'town' },
  grong: { name: 'Grong', lat: 64.465, lon: 12.3134, kind: 'town' },
  skorovatn: { name: 'Skorovatn', lat: 64.6437, lon: 13.1135, kind: 'town' },
  gudfjell: { name: 'Gudfjelløya', lat: 64.732, lon: 13.3703, kind: 'peak' },
  royrvik: { name: 'Røyrvik', lat: 64.8839, lon: 13.5626, kind: 'town' },
  tunnsjoen: { name: 'Tunnsjøen', lat: 64.69, lon: 13.25, kind: 'lake' },
  limingen: { name: 'Limingen', lat: 64.76, lon: 13.75, kind: 'lake' },
  snasa: { name: 'Snåsavatnet', lat: 64.15, lon: 11.95, kind: 'lake' },
  kvigtind: { name: 'Kvigtinden', lat: 65.226, lon: 13.794, kind: 'peak' },
  namsvatn: { name: 'Mortens gård', lat: 64.9821, lon: 13.5862, kind: 'farm' },
  namsvatnR: { name: 'Namsvatnet', lat: 64.9821, lon: 13.5862, kind: 'farm' },
  namsvatnet: { name: 'Namsvatnet', lat: 65.016, lon: 13.6, kind: 'lake' },
  godfisk: { name: 'Godfisktjønna', lat: 64.9925, lon: 13.7112, kind: 'cabin', dx: 0, dy: 8, align: 'center' },
  lomtj: { name: 'Lomtjønna', lat: 64.9928, lon: 13.6963, kind: 'spot', dx: -3, dy: 3, align: 'right' },
  sundtj: { name: 'Sundtjønna', lat: 64.9969, lon: 13.6959, kind: 'spot', dx: -3, dy: -3, align: 'right' },
  gollom: { name: 'Gollomvatnet', lat: 64.9732, lon: 13.6766, kind: 'spot' },
  rokjikjin: { name: 'Rokjikjin', lat: 64.9903, lon: 13.7732, kind: 'peak' },
  seter: { name: 'Seterklumpen', lat: 64.9528, lon: 13.7902, kind: 'peak' },
  derga: { name: 'Dergafjellet', lat: 64.9364, lon: 13.683, kind: 'peak' },
  rensel: { name: 'Renselskaret', lat: 64.9434, lon: 13.8107, kind: 'spot' },
  sultifisk: { name: 'Sultifiskåsen', lat: 64.993, lon: 13.7449, kind: 'spot', dx: 0, dy: -6, align: 'center', optional: true },
  nurs: { name: 'Nursfjellet', lat: 64.9586, lon: 13.9681, kind: 'peak' },
  landing: { name: '', lat: 64.9992, lon: 13.709, kind: 'none' },
  gamma: { name: 'Gamma', lat: 64.9912, lon: 13.7178, kind: 'none' },
  gammaD: { name: 'Gamma', lat: 64.9912, lon: 13.7178, kind: 'spot', dx: 4, dy: 3, optional: 'gamma' },
  namsvatnetD: { name: 'Namsvatnet', lat: 65.0055, lon: 13.70, kind: 'lake' },
};

// Which labels each map shows.
const MAP_LABELS = {
  region: ['steinkjer', 'grong', 'skorovatn', 'gudfjell', 'royrvik', 'tunnsjoen', 'limingen', 'snasa', 'namsvatnR'],
  local: ['namsvatnet', 'namsvatn', 'godfisk', 'gollom', 'rokjikjin', 'seter', 'derga', 'rensel', 'nurs', 'sultifisk', 'sundtj', 'lomtj'],
  detail: ['namsvatnetD', 'godfisk', 'gollom', 'rokjikjin', 'sultifisk', 'sundtj', 'lomtj', 'gammaD'],
};
// From most to least detailed; the map screen picks the first that fits the route.
const MAP_ORDER = ['detail', 'local', 'region'];
const MAP_SCALE_KM = { region: 20, local: 1, detail: 0.5 };

const MAP_PAL = [
  [203, 191, 148],  // a open mountain / land
  [79, 134, 189],   // b water
  [95, 138, 74],    // c forest
  [181, 176, 113],  // d bog
  [168, 112, 80],   // e road
  [95, 154, 208],   // f river
];

function decodeMap(m) {
  const px = new Uint8Array(m.w * m.h);
  m.rows.forEach((row, y) => {
    let x = 0;
    row.replace(/(\d+)([a-f])/g, (_, n, c) => {
      px.fill(c.charCodeAt(0) - 97, y * m.w + x, y * m.w + x + +n);
      x += +n;
      return '';
    });
  });
  return px;
}

function renderMapCanvas(m, px) {
  const c = document.createElement('canvas');
  c.width = m.w;
  c.height = m.h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(m.w, m.h);
  const at = (x, y) => (x < 0 || y < 0 || x >= m.w || y >= m.h) ? -1 : px[y * m.w + x];
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const code = px[y * m.w + x];
      let [r, gg, b] = MAP_PAL[code];
      const n = hash(x, y);
      if (code === 1) {
        // Darker rim where water meets land, lighter in open water.
        const shore = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some(v => v !== 1 && v !== 5 && v !== -1);
        if (shore) { r -= 22; gg -= 26; b -= 24; } else if (n > 0.97) { r += 25; gg += 25; b += 20; }
      } else if (code === 2) {
        if (n > 0.7) { r -= 18; gg -= 18; b -= 14; }
      } else if (code === 3) {
        if (n > 0.8) { r -= 14; gg -= 10; b -= 20; }
      } else if (code === 0) {
        if (n > 0.85) { r -= 10; gg -= 10; b -= 8; }
      }
      const i = (y * m.w + x) * 4;
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

const MAPS = {};
for (const [name, m] of Object.entries(MAPDATA)) {
  const px = decodeMap(m);
  const [lon0, lon1, lat0, lat1] = m.bbox;
  const cos = Math.cos((lat0 + lat1) / 2 * Math.PI / 180);
  const k = m.w / ((lon1 - lon0) * cos);
  MAPS[name] = {
    ...m, px, canvas: renderMapCanvas(m, px),
    project: (lat, lon) => [(lon - lon0) * cos * k, (lat1 - lat) * k],
    kmPerPx: (lat1 - lat0) * 111.2 / m.h,
  };
}

// Shortest path along road pixels between two places (8-connected BFS).
function roadPath(map, a, b) {
  const { w, h, px } = map;
  const snap = ([x, y]) => {
    x = Math.round(x); y = Math.round(y);
    for (let r = 0; r < 8; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && px[Y * w + X] === 4) return Y * w + X;
      }
    }
    return -1;
  };
  const s = snap(a), t = snap(b);
  if (s < 0 || t < 0) return null;
  const prev = new Int32Array(w * h).fill(-1);
  prev[s] = s;
  const queue = [s];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    if (cur === t) break;
    const cx = cur % w, cy = (cur / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = cx + dx, Y = cy + dy;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const ni = Y * w + X;
      if (prev[ni] !== -1 || px[ni] !== 4) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (prev[t] === -1) return null;
  const out = [];
  for (let cur = t; cur !== s; cur = prev[cur]) out.push([cur % w + 0.5, ((cur / w) | 0) + 0.5]);
  out.push([s % w + 0.5, ((s / w) | 0) + 0.5]);
  return [a, ...out.reverse(), b];
}

function routeLatLon(cfg) {
  return cfg.route.map(k => typeof k === 'string' ? [PLACES[k].lat, PLACES[k].lon] : k);
}

function pickView(cfg) {
  const pts = routeLatLon(cfg);
  for (const name of MAP_ORDER) {
    const m = MAPS[name];
    const margin = name === 'region' ? 0 : 14;
    if (pts.every(([lat, lon]) => { const [x, y] = m.project(lat, lon); return x >= margin && x <= m.w - margin && y >= margin + 10 && y <= m.h - margin; })) return name;
  }
  return 'region';
}

function buildRoute(cfg) {
  const map = MAPS[cfg.view];
  const pts = cfg.route.map(k => typeof k === 'string' ? map.project(PLACES[k].lat, PLACES[k].lon) : map.project(k[0], k[1]));
  let path = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const seg = cfg.roads ? roadPath(map, pts[i - 1], pts[i]) : null;
    path = path.concat(seg ? seg.slice(1) : [pts[i]]);
  }
  const lens = [0];
  for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return { path, lens, total: lens[lens.length - 1] };
}

function routePoint(route, d) {
  const { path, lens } = route;
  let i = 1;
  while (i < lens.length - 1 && lens[i] < d) i++;
  const f = lens[i] === lens[i - 1] ? 0 : clamp((d - lens[i - 1]) / (lens[i] - lens[i - 1]), 0, 1);
  return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f];
}

// ---------- flow ----------
function startMap(i) {
  const def = LEVELS[i];
  if (!def.map) { startIntro(i); return; }
  game.levelIndex = i;
  loadLevel(i);
  const cfg = { ...def.map, view: pickView(def.map) };
  const route = buildRoute(cfg);
  game.mapView = { cfg, route, d: 0, duration: clamp(route.total * 3, 80, 220), done: false };
  setState('map');
}

function updateMap() {
  const mv = game.mapView;
  if (!mv.done) {
    mv.d = Math.min(mv.route.total, mv.d + mv.route.total / mv.duration);
    if (mv.d >= mv.route.total) mv.done = true;
  }
  if (game.stateT > 15 && okPressed()) {
    if (!mv.done) { mv.d = mv.route.total; mv.done = true; }
    else startIntroCard(game.levelIndex);
  }
  if (pressed.has('esc')) setState('title');
}

// The region map sits against the left edge; where a touch pad overlaps the
// picture it moves right, so the start of the route (Steinkjer) isn't under it.
const mapOffsetX = cfg => cfg.view === 'region' ? Math.round(touchOverlap / S) : 0;

function drawMapScreen() {
  const mv = game.mapView, cfg = mv.cfg, map = MAPS[cfg.view];
  const ox = mapOffsetX(cfg);
  R(0, 0, VW, VH, '#e9dfc2');
  g.drawImage(map.canvas, ox, 0);
  const { route } = mv;
  // Route: walked part solid, the rest dotted.
  const step = 0.5;
  for (let d = 0; d <= route.total; d += step) {
    const [x, y] = routePoint(route, d);
    if (d <= mv.d) R(ox + x - 0.5, y - 0.5, 1, 1, '#c8202a');
    else if (Math.floor(d / 2) % 2 === 0) R(ox + x - 0.5, y - 0.5, 1, 1, 'rgba(120,30,30,0.7)');
  }
  // Place markers.
  for (const key of MAP_LABELS[cfg.view]) {
    const p = PLACES[key];
    if (p.optional && !cfg.route.includes(p.optional === true ? key : p.optional)) continue;
    const [x, y] = map.project(p.lat, p.lon);
    if (p.kind === 'peak') tri(ox + x, y - 3, 4, 3, '#5a4a3a');
    else if (p.kind === 'town' || p.kind === 'farm') { R(ox + x - 1, y - 1, 3, 3, '#1b1a22'); R(ox + x, y, 1, 1, '#f3ead2'); }
    else if (p.kind === 'cabin') { tri(ox + x, y - 4, 3, 3, '#a8322a'); R(ox + x - 2, y - 1, 5, 3, '#6a3e20'); }
    else if (p.kind === 'spot') R(ox + x - 1, y - 1, 2, 2, '#1b1a22');
  }
  // The traveller: Ingjald's head bobbing along the route.
  const [mx, my] = routePoint(route, mv.d);
  const head = SPR.players[game.charKey].normal.idle;
  const bob = mv.done ? Math.round(Math.sin(game.t * 0.15)) : (Math.floor(game.t / 6) % 2);
  R(ox + mx - 5, my + 1, 10, 2, 'rgba(0,0,0,0.25)');
  g.drawImage(head, 0, 0, 16, 14, Math.round(ox + mx - 8), Math.round(my - 13 - bob), 16, 14);
}

function drawMapText() {
  const mv = game.mapView, cfg = mv.cfg, map = MAPS[cfg.view];
  const def = LEVELS[game.levelIndex], ox = mapOffsetX(cfg);
  // Place labels with a dark outline.
  sx.textBaseline = 'middle';
  for (const key of MAP_LABELS[cfg.view]) {
    const p = PLACES[key];
    if (!p.name || (p.optional && !cfg.route.includes(p.optional === true ? key : p.optional))) continue;
    const [x, y] = map.project(p.lat, p.lon);
    const lake = p.kind === 'lake';
    font((lake ? 4.6 : 4.2) * S, lake ? 'italic' : 'bold', lake ? 'Georgia, serif' : undefined);
    sx.textAlign = p.align || (p.kind === 'peak' || lake ? 'center' : 'left');
    const dx = p.dx ?? (p.kind === 'peak' || lake ? 0 : 4), dy = p.dy ?? (p.kind === 'peak' ? -7 : 0);
    const tx = (ox + x + dx) * S, ty = (y + dy) * S;
    sx.lineWidth = Math.max(2, S * 0.9);
    sx.strokeStyle = lake ? 'rgba(30,50,80,0.7)' : 'rgba(30,24,16,0.85)';
    sx.strokeText(p.name, tx, ty);
    sx.fillStyle = lake ? '#d8ecfa' : '#fff6dc';
    sx.fillText(p.name, tx, ty);
  }
  // Kvigtind lies north of the local maps.
  if (cfg.view !== 'region') {
    const x = clamp(map.project(65.03, PLACES.kvigtind.lon)[0], 70, VW - 142);
    font(4 * S, 'bold');
    sx.textAlign = 'right';
    sx.strokeText('▲ Kvigtind (Børgefjell)', (x + 6) * S, 7 * S);
    sx.fillStyle = '#fff6dc';
    sx.fillText('▲ Kvigtind (Børgefjell)', (x + 6) * S, 7 * S);
  }
  // Title banner.
  const panelX = cfg.view === 'region' ? (ox + map.w + 8) * S : (VW - 130) * S;
  const panelW = cfg.view === 'region' ? screen.width - panelX - 6 * S : 124 * S;
  const panelY = cfg.view === 'region' ? 20 * S : 6 * S;
  sx.textAlign = 'left';
  sx.textBaseline = 'alphabetic';
  sx.fillStyle = 'rgba(243,234,210,0.93)';
  sx.strokeStyle = '#7a5a3a';
  sx.lineWidth = S;
  const lines = [];
  font(5 * S, '', 'Georgia, serif');
  for (const l of wrap(cfg.caption || '', panelW - 12 * S)) lines.push(l);
  const panelH = 30 * S + lines.length * 6.5 * S;
  sx.beginPath(); sx.roundRect(panelX, panelY, panelW, panelH, 3 * S); sx.fill(); sx.stroke();
  font(4 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#9a7a55';
  sx.fillText(`KAPITTEL ${game.levelIndex + 1}`, panelX + 6 * S, panelY + 9 * S);
  font(8 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#3a2a1a';
  sx.fillText(def.title, panelX + 6 * S, panelY + 20 * S);
  font(5 * S, '', 'Georgia, serif');
  sx.fillStyle = '#2a2018';
  lines.forEach((l, i) => sx.fillText(l, panelX + 6 * S, panelY + 28 * S + i * 6.5 * S));
  // Scale bar, north arrow and attribution.
  const km = MAP_SCALE_KM[cfg.view];
  const barPx = km / map.kmPerPx;
  const bx = (cfg.view === 'region' ? ox + map.w + 8 : VW - barPx - 8) * S, by = (VH - 14) * S;
  sx.fillStyle = 'rgba(243,234,210,0.85)';
  sx.fillRect(bx - 3 * S, by - 7 * S, barPx * S + 6 * S, 11 * S);
  sx.fillStyle = '#1b1a22';
  sx.fillRect(bx, by, barPx * S, S);
  sx.fillRect(bx, by - 2 * S, S * 0.6, 3 * S);
  sx.fillRect(bx + barPx * S - S * 0.6, by - 2 * S, S * 0.6, 3 * S);
  font(3.6 * S, 'bold');
  sx.fillText(km < 1 ? `${km * 1000} m` : `${km} km`, bx + 1, by - 2.5 * S);
  font(3 * S, '');
  sx.textAlign = 'right';
  sx.fillStyle = 'rgba(30,24,16,0.85)';
  sx.fillText('Kart: © OpenStreetMap-bidragsytere · Stedsnavn: Kartverket', screen.width - 3 * S, screen.height - 2.5 * S);
  sx.textAlign = 'center';
  font(4.6 * S, 'bold');
  sx.fillStyle = Math.floor(game.t / 30) % 2 ? '#3a2a1a' : '#7a5a3a';
  const hint = mv.done ? byInput('Trykk Enter for å fortsette', 'Trykk på skjermen for å fortsette') : '';
  if (cfg.view === 'region') sx.fillText(hint, panelX + panelW / 2, (VH - 26) * S);
  else {
    sx.lineWidth = Math.max(2, S * 0.9);
    sx.strokeStyle = 'rgba(243,234,210,0.9)';
    sx.strokeText(hint, panelX + panelW / 2, panelY + panelH + 8 * S);
    sx.fillText(hint, panelX + panelW / 2, panelY + panelH + 8 * S);
  }
  sx.textAlign = 'left';
}
