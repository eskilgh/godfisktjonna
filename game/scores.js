'use strict';
// High scores: points per chapter and for a whole run, shared between devices
// through Firestore (REST, no SDK). Without a config in scores-config.js, or with
// debug URL parameters, scores stay on this device only.
//
// Points per chapter. While playing (liveScore, shown in the HUD):
//   + 100 for every item the chapter needs, 150 for every extra one
//     (fish by weight: 100 per kilo needed, 500 per extra kilo)
//   - 100 per lost heart, at most 500
// and when the chapter is won (chapterScore):
//   + 1000 for finishing
//   + up to 1000 for speed: 667 at the chapter's par time, 1000 at 1.5x faster
// Firestore layout: boards/{k1..k9|total}/scores/{id}, rules in firestore.rules
// (the stored `extra` field holds the item points).

const SCORE = {
  base: 1000, speed: 1000, perHit: 100, maxHits: 500,
  item: 100, extra: 150, perUnit: { vekt: [0.1, 0.5] },   // [needed, extra] points per unit
};
const PAR = { reisa: 60, namsvatnet: 60, godfisktjonna: 90, donkraften: 75, otervind: 90, gammekveld: 75, rokjikjin: 45, renselskaret: 90, vinter: 90 };
const ITEM_WORDS = { tekake: ['tekake', 'tekaker'], geitost: ['geitost', 'geitoster'], donkraft: ['donkraft', 'donkrafter'], fisk: ['fisk', 'fisk'], ris: ['risbunt', 'risbunter'], molte: ['molte', 'molter'], storfisk: ['storørret', 'storørreter'], rype: ['rype', 'ryper'] };

// Points for what has been collected so far, and the hit penalty.
function itemPoints(lv) {
  const req = lv.def.req || {};
  let pts = 0;
  for (const [k, n] of Object.entries(lv.counts || {})) {
    const need = Math.min(n, req[k] || 0), extra = n - need;
    const [a, b] = SCORE.perUnit[k] || [SCORE.item, SCORE.extra];
    pts += need * a + extra * b;
  }
  return Math.round(pts);
}
const hitPenalty = lv => Math.min(SCORE.maxHits, SCORE.perHit * (lv.hits || 0));
const liveScore = lv => itemPoints(lv) - hitPenalty(lv);
// «2 tekaker, 1 geitost» / «3,2 kg fisk» for the score screen.
function itemWords(lv) {
  return Object.entries(lv.counts || {}).filter(([, n]) => n > 0).map(([k, n]) => {
    if (k === 'vekt') return `${ITEM_INFO.vekt.fmt(n)} kg fisk`;
    const [one, many] = ITEM_WORDS[k] || [k, k];
    return `${n} ${n === 1 ? one : many}`;
  }).join(', ');
}

function chapterScore(lv, def) {
  const secs = Math.max(1, (lv.clock || 0) / 60);
  const par = PAR[def.id] || 90;
  const speed = Math.round(SCORE.speed * Math.min(1.5, par / secs) / 1.5);
  const hits = lv.hits || 0, penalty = hitPenalty(lv), items = itemPoints(lv);
  return {
    board: 'k' + (LEVELS.indexOf(def) + 1), secs, par, speed, hits, penalty, items, itemText: itemWords(lv),
    extra: items, points: Math.max(0, SCORE.base + speed + items - penalty),
  };
}

const scores = (() => {
  const cfg = typeof SCORES_CONFIG !== 'undefined' ? SCORES_CONFIG : {};
  // Debug parameters (jumping to a chapter, giving items, ...) don't count.
  const testMode = [...params.keys()].some(k => !['touch', 'crawl', 'nocrawl', 'char'].includes(k));
  const online = !!(cfg.projectId && typeof fetch !== 'undefined');
  const base = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents`;
  const store = (() => { try { return window.localStorage || null; } catch (e) { return null; } })();
  const getJSON = (k, d) => { try { return JSON.parse(store.getItem(k)) || d; } catch (e) { return d; } };
  const setJSON = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const lists = {};   // board -> { status: 'loading'|'ok'|'error', top: [...] }

  // Firestore's typed JSON.
  const enc = v => typeof v === 'string' ? { stringValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  const dec = f => f.stringValue ?? (f.integerValue != null ? +f.integerValue : f.doubleValue ?? f.timestampValue ?? null);
  const api = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).then(r => r.ok ? r.json() : r.text().then(t => Promise.reject(new Error(r.status + ' ' + t))));

  function local(board) { return getJSON('godfisk-scores-' + board, []); }
  function sortTop(arr) { return arr.slice().sort((a, b) => b.points - a.points).slice(0, 10); }

  function fetchTop(board) {
    if (!online) return Promise.resolve(sortTop(local(board)));
    return api(`/boards/${board}:runQuery`, {
      structuredQuery: { from: [{ collectionId: 'scores' }], orderBy: [{ field: { fieldPath: 'points' }, direction: 'DESCENDING' }], limit: 10 },
    }).then(rows => rows.filter(r => r.document).map(r => {
      const o = { id: r.document.name.split('/').pop() };
      for (const [k, f] of Object.entries(r.document.fields)) o[k] = dec(f);
      return o;
    }));
  }
  function fetchRank(board, points) {
    if (!online) return Promise.resolve(local(board).filter(s => s.points > points).length + 1);
    return api(`/boards/${board}:runAggregationQuery`, {
      structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId: 'scores' }], where: { fieldFilter: { field: { fieldPath: 'points' }, op: 'GREATER_THAN', value: { integerValue: String(points) } } } },
        aggregations: [{ alias: 'n', count: {} }],
      },
    }).then(r => +r[0].result.aggregateFields.n.integerValue + 1);
  }

  function load(board) {
    const l = lists[board] = lists[board] || { top: [] };
    l.status = 'loading';
    return fetchTop(board).then(top => { l.top = top; l.status = 'ok'; }, () => { l.status = 'error'; });
  }

  const newId = () => Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[Math.floor(Math.random() * 62)]).join('');
  function send(entry) {
    const { board, id, ...data } = entry;
    if (!online) {
      const arr = local(board);
      arr.push({ ...data, id });
      setJSON('godfisk-scores-' + board, arr.sort((a, b) => b.points - a.points).slice(0, 50));
      return Promise.resolve();
    }
    const fields = {};
    for (const [k, v] of Object.entries(data)) fields[k] = enc(v);
    return api(':commit', {
      writes: [{
        update: { name: `projects/${cfg.projectId}/databases/(default)/documents/boards/${board}/scores/${id}`, fields },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      }],
    }).catch(err => {
      // Rejected by the rules: no point retrying. Otherwise (offline) keep it for later.
      if (/^4\d\d /.test(err.message)) throw err;
      setJSON('godfisk-pending', [...getJSON('godfisk-pending', []).filter(p => p.id !== id), entry]);
      throw err;
    });
  }
  // Scores saved while offline are sent the next time the game loads.
  function flush() {
    if (!online) return;
    const pending = getJSON('godfisk-pending', []);
    setJSON('godfisk-pending', []);
    for (const p of pending) send(p).catch(() => {});
  }

  // Save a result: { board, name, points, secs, hits, extra, char }. Returns a
  // promise of the rank. Results get an id first, so the list can highlight it.
  function submit(result) {
    const entry = { board: result.board, id: newId(), name: result.name, points: result.points, secs: Math.round(result.secs * 10) / 10, hits: result.hits, extra: result.extra, char: result.char || '' };
    result.id = entry.id;
    if (testMode) return Promise.reject(new Error('test mode'));
    return send(entry).then(() => load(entry.board)).then(() => fetchRank(entry.board, entry.points));
  }

  return {
    online, testMode, lists, load, submit, flush,
    get name() { return store ? store.getItem('godfisk-name') || '' : ''; },
    set name(v) { if (store) try { store.setItem('godfisk-name', v); } catch (e) { /* private mode */ } },
  };
})();
scores.flush();

// ---------- the player's name, asked when a new game starts ----------
// Prefilled with the last name, so one tap goes on (and a phone can be passed
// around the family). Skipping plays without saving scores.
const nameBox = (() => {
  const form = document.getElementById('namebox');
  if (!form || !form.querySelector) return null;
  const input = form.querySelector('input');
  let done = null;
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = input.value.trim().slice(0, 16);
    if (!v) return input.focus();
    close(v);
  });
  form.querySelector('.skip').addEventListener('click', () => close(null));
  form.addEventListener('keydown', e => { if (e.key === 'Escape') close(null); });
  function close(v) {
    form.hidden = true;
    document.body.classList.remove('typing');
    input.blur();
    const cb = done;
    done = null;
    if (cb) cb(v);
  }
  return {
    get open() { return !form.hidden; },
    ask(cb) {
      done = cb;
      input.value = scores.name;
      form.hidden = false;
      document.body.classList.add('typing');
      // Phones only open the keyboard from a tap, so don't steal focus there.
      if (!isTouch()) setTimeout(() => input.focus(), 0);
    },
  };
})();

// Called instead of going straight on after a chapter's closing text.
function showScore() {
  const def = LEVELS[game.levelIndex];
  const r = chapterScore(L, def);
  r.char = game.charKey;
  r.title = `${game.levelIndex + 1}. ${def.title}`;
  game.result = r;
  // A run (started from the title screen, chapters in order) adds up to the total.
  if (game.run && game.run.next === game.levelIndex) {
    game.run.chapters.push({ title: def.title, points: r.points, secs: r.secs, hits: r.hits, extra: r.extra });
    game.run.next++;
  }
  enterScore(r);
}
function showRunTotal() {
  const run = game.run;
  const sum = k => run.chapters.reduce((a, c) => a + c[k], 0);
  const r = { board: 'total', title: 'Hele spillet', total: true, chapters: run.chapters, char: game.charKey, points: sum('points'), secs: sum('secs'), hits: sum('hits'), extra: sum('extra') };
  game.result = r;
  game.run = null;
  enterScore(r);
}
function askName() {
  setState('name');
  if (!nameBox) return beginRun(null);
  nameBox.ask(name => {
    if (name) scores.name = name;
    beginRun(name);
  });
}
function beginRun(name) {
  game.playerName = name;
  game.run = { next: 0, chapters: [] };  // a full run adds up to the whole-game list
  startMap(0);
}

// ---------- the score screen after each chapter ----------
// game.result holds the chapter's points; they are saved under the name given
// at the start.
function enterScore(r) {
  r.status = scores.testMode ? 'test' : game.playerName ? 'saving' : 'skipped';
  setState('score');
  scores.load(r.board);
  if (r.status !== 'saving') return;
  r.name = game.playerName;
  scores.submit(r).then(rank => { r.status = 'saved'; r.rank = rank; }, err => { r.status = 'error'; r.error = String(err); });
}
function scoreStep() {
  if (game.stateT > 20 && okPressed()) {
    if (game.result.total) { game.card = EPILOGUE; setState('end'); return; }
    const runDone = game.run && game.run.next >= LEVELS.length;
    if (game.levelIndex + 1 >= LEVELS.length && runDone) return showRunTotal();
    afterOutro();
  }
}

// ---------- top lists from the title screen ----------
const BOARDS = [...LEVELS.map((d, i) => ({ id: 'k' + (i + 1), title: `${i + 1}. ${d.title}` })), { id: 'total', title: 'Hele spillet' }];
function openBoards() {
  game.boardSel = game.boardSel || 0;
  setState('boards');
  scores.load(BOARDS[game.boardSel].id);
}
function boardsStep() {
  let d = 0;
  if (pressed.has('left')) d = -1;
  if (pressed.has('right')) d = 1;
  if (tap) d = tap.x < 0.25 ? -1 : tap.x > 0.75 ? 1 : 0;
  if (d) {
    game.boardSel = (game.boardSel + d + BOARDS.length) % BOARDS.length;
    scores.load(BOARDS[game.boardSel].id);
  } else if (game.stateT > 10 && (pressed.has('esc') || pressed.has('ok') || pressed.has('jump') || pressed.has('board') || tap)) {
    setState('title');
  }
}

// ---------- drawing ----------
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Running score in the HUD, under the chapter title: pops «+150» when something
// is picked up and «−100» on a hit, with the chapter clock against par below.
function drawLiveScore(y) {
  const pts = liveScore(L);
  if (L.shownScore == null) L.shownScore = pts;
  if (pts !== L.shownScore) { L.scorePop = { d: pts - L.shownScore, t: 50 }; L.shownScore = pts; }
  const x = screen.width - 5 * S;
  sx.textAlign = 'right';
  const pop = L.scorePop && L.scorePop.t > 0 ? L.scorePop : null;
  font(6 * S, 'bold');
  const scale = pop && pop.t > 40 ? 1 + (pop.t - 40) * 0.02 : 1;
  font(6 * S * scale, 'bold');
  sx.fillStyle = 'rgba(20,22,30,0.6)';
  sx.fillText(`Poeng ${pts}`, x + S * 0.6, y + S * 0.6);
  hudOutline(`Poeng ${pts}`, x, y);
  sx.fillStyle = pop ? (pop.d > 0 ? '#ffe14a' : '#ff8a70') : '#ffffff';
  sx.fillText(`Poeng ${pts}`, x, y);
  if (pop) {
    const w = sx.measureText(`Poeng ${pts}`).width;
    font(5 * S, 'bold');
    sx.globalAlpha = Math.min(1, pop.t / 20);
    sx.fillStyle = pop.d > 0 ? '#ffe14a' : '#ff8a70';
    sx.fillText((pop.d > 0 ? '+' : '−') + Math.abs(pop.d), x - w - 3 * S, y - (50 - pop.t) * 0.12 * S);
    sx.globalAlpha = 1;
    pop.t--;
  }
  // The clock, so the speed bonus makes sense: white while under par.
  const secs = (L.clock || 0) / 60, par = PAR[L.def.id] || 90;
  font(3.8 * S, 'bold');
  sx.fillStyle = 'rgba(20,22,30,0.6)';
  sx.fillText(`${fmtTime(secs)} / ${fmtTime(par)}`, x + S * 0.5, y + 7 * S + S * 0.5);
  hudOutline(`${fmtTime(secs)} / ${fmtTime(par)}`, x, y + 7 * S);
  sx.fillStyle = secs <= par ? 'rgba(255,255,255,0.85)' : 'rgba(255,200,170,0.85)';
  sx.fillText(`${fmtTime(secs)} / ${fmtTime(par)}`, x, y + 7 * S);
  sx.textAlign = 'left';
}
function scorePanel(x, y, w, h) {
  sx.fillStyle = '#f3ead2';
  sx.strokeStyle = '#7a5a3a';
  sx.lineWidth = S;
  sx.beginPath(); sx.roundRect(x, y, w, h, 4 * S); sx.fill(); sx.stroke();
}
function drawTopList(board, x, y, w, highlightId) {
  const l = scores.lists[board] || { status: 'loading', top: [] };
  font(6.5 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#3a2a1a';
  sx.textAlign = 'left';
  sx.fillText(scores.online ? 'Toppliste' : 'Toppliste (denne enheten)', x, y);
  y += 9 * S;
  font(5 * S, 'bold');
  if (!l.top.length) {
    sx.fillStyle = '#7a6a5a';
    sx.fillText(l.status === 'loading' ? 'Henter …' : l.status === 'error' ? 'Fikk ikke hentet lista (nett?)' : 'Ingen poeng ennå – bli den første!', x, y);
    return;
  }
  l.top.forEach((s, i) => {
    const me = s.id && s.id === highlightId;
    if (me) {
      sx.fillStyle = 'rgba(255,225,74,0.55)';
      sx.fillRect(x - 2 * S, y - 5 * S, w + 4 * S, 7 * S);
    }
    sx.fillStyle = i === 0 ? '#9a6a00' : '#3a2a1a';
    sx.textAlign = 'right';
    sx.fillText(`${i + 1}.`, x + 9 * S, y);
    sx.textAlign = 'left';
    let name = String(s.name || '?');
    while (sx.measureText(name).width > w - 46 * S && name.length > 1) name = name.slice(0, -1);
    sx.fillText(name, x + 12 * S, y);
    sx.textAlign = 'right';
    sx.fillText(String(s.points), x + w, y);
    font(3.8 * S, '');
    sx.fillStyle = '#7a6a5a';
    sx.fillText(fmtTime(s.secs || 0), x + w - 22 * S, y);
    font(5 * S, 'bold');
    y += 7.4 * S;
  });
  sx.textAlign = 'left';
}

function drawScore() {
  const r = game.result;
  sx.fillStyle = 'rgba(14,17,26,0.78)';
  sx.fillRect(0, 0, screen.width, screen.height);
  const x = 12 * S, y = 10 * S, w = screen.width - 24 * S, h = screen.height - 30 * S;
  scorePanel(x, y, w, h);
  const colW = w / 2 - 14 * S, lx = x + 10 * S, rx = x + w / 2 + 6 * S;
  sx.textAlign = 'left';
  font(4.6 * S, 'bold');
  sx.fillStyle = '#9a7a4a';
  sx.fillText(r.total ? 'GRATULERER – HELE SPILLET!' : 'KAPITTEL FULLFØRT', lx, y + 11 * S);
  font(8 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#3a2a1a';
  sx.fillText(r.title, lx, y + 21 * S);

  // Breakdown.
  let ly = y + 33 * S;
  const line = (label, detail, pts) => {
    font(5.2 * S, 'bold');
    sx.fillStyle = '#3a2a1a';
    sx.textAlign = 'left';
    sx.fillText(label, lx, ly);
    font(4.2 * S, '');
    sx.fillStyle = '#7a6a5a';
    if (detail) sx.fillText(detail, lx + 34 * S, ly);
    font(5.2 * S, 'bold');
    sx.fillStyle = '#3a2a1a';
    sx.textAlign = 'right';
    sx.fillText(pts, lx + colW, ly);
    ly += 8.5 * S;
  };
  if (r.total) {
    for (const c of r.chapters) {
      font(4.2 * S, '');
      sx.fillStyle = '#3a2a1a';
      sx.textAlign = 'left';
      sx.fillText(c.title, lx, ly);
      sx.textAlign = 'right';
      sx.fillText(String(c.points), lx + colW, ly);
      ly += 5.6 * S;
    }
    ly += 2 * S;
  } else {
    line('Fullført', '', String(SCORE.base));
    line('Fart', `${fmtTime(r.secs)} (mål ${fmtTime(r.par)})`, '+' + r.speed);
    line('Samlet', r.itemText || '–', '+' + r.items);
    line('Skader', r.hits ? `${r.hits} ${r.hits === 1 ? 'skade' : 'skader'}` : 'ingen!', r.penalty ? '−' + r.penalty : '0');
  }
  sx.fillStyle = '#7a5a3a';
  sx.fillRect(lx, ly - 5 * S, colW, S * 0.6);
  ly += 4 * S;
  font(9 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#3a2a1a';
  sx.textAlign = 'left';
  sx.fillText('Sum', lx, ly);
  sx.textAlign = 'right';
  sx.fillText(String(r.points), lx + colW, ly);

  // Status of saving, right under the sum: the panel's bottom corners are under
  // the touch pads on 16:9 phones.
  font(4.6 * S, 'italic', 'Georgia, serif');
  sx.textAlign = 'left';
  sx.fillStyle = r.status === 'error' ? '#a0302a' : '#5a4a3a';
  const status = {
    saving: 'Lagrer …',
    saved: `Lagret, ${r.name}! Du er nr. ${r.rank} på lista.`,
    error: 'Fikk ikke lagret nå – prøver igjen neste gang.',
    skipped: 'Spiller uten navn – poengene lagres ikke.',
    test: 'Testmodus (debug-adresse): poengene lagres ikke.',
  }[r.status];
  if (status) sx.fillText(status, lx, Math.min(ly + 13 * S, y + h - 6 * S));

  drawTopList(r.board, rx, y + 13 * S, colW, r.id);

  sx.textAlign = 'center';
  font(4.6 * S, 'bold');
  sx.fillStyle = Math.floor(game.t / 30) % 2 ? '#f3ead2' : '#c8bfa6';
  sx.fillText(byInput('Trykk Enter / mellomrom for å fortsette', 'Trykk A for å fortsette'), screen.width / 2, screen.height - 7 * S);
  sx.textAlign = 'left';
}

// Behind the name box: the character select, dimmed, with the question.
function drawNameScreen() {
  drawSelect();
  sx.fillStyle = 'rgba(14,17,26,0.8)';
  sx.fillRect(0, 0, screen.width, screen.height);
  sx.textAlign = 'center';
  font(11 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#fff6dc';
  sx.fillText('Hva heter du?', screen.width / 2, 48 * S);
  font(5.5 * S, 'italic', 'Georgia, serif');
  sx.fillStyle = '#e8e4d8';
  sx.fillText('Poengene dine etter hvert kapittel havner på topplista under dette navnet.', screen.width / 2, 64 * S);
  sx.textAlign = 'left';
}

function drawBoards() {
  drawMenuBackdrop();
  sx.drawImage(view, 0, 0, screen.width, screen.height);
  sx.fillStyle = 'rgba(14,17,26,0.6)';
  sx.fillRect(0, 0, screen.width, screen.height);
  const b = BOARDS[game.boardSel];
  const w = 190 * S, x = (screen.width - w) / 2, y = 8 * S, h = screen.height - 26 * S;
  scorePanel(x, y, w, h);
  sx.textAlign = 'center';
  font(8 * S, 'bold', 'Georgia, serif');
  sx.fillStyle = '#3a2a1a';
  sx.fillText(b.title, screen.width / 2, y + 14 * S);
  font(6 * S, 'bold', 'sans-serif');
  sx.fillStyle = '#9a7a4a';
  sx.fillText('◀', x + 11 * S, y + 14 * S);
  sx.fillText('▶', x + w - 11 * S, y + 14 * S);
  drawTopList(b.id, x + 14 * S, y + 27 * S, w - 28 * S, null);
  sx.textAlign = 'center';
  font(4.6 * S, 'bold');
  sx.fillStyle = '#f3ead2';
  sx.fillText(byInput('← →  bytt liste   ·   Enter  tilbake', 'Trykk på sidene for å bytte liste  ·  midten for å gå tilbake'), screen.width / 2, screen.height - 7 * S);
  sx.textAlign = 'left';
}
