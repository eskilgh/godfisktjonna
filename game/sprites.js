// Pixel sprites for "Godfisktjønna".
// Humans are 16x24: 14 head rows + 7 body rows + 3 leg rows, facing right.
// Shared symbols: K outline, S skin, s skin shadow, W shirt, w shirt shadow,
// A lower arm, P pants, L lower leg, B feet. Anything else is per-character.

const BODY = [
  '....KWWSSWWK....',
  '...KWWWSSWWWK...',
  '..KWWwWWWWwWWK..',
  '..KAAwWWWWwAAK..',
  '..KAAwWWWWwAAK..',
  '..KSSKwwwwKSSK..',
  '...KKPPPPPPKK...',
];

const BODY_DRESS = [
  '....KWWSSWWK....',
  '...KWWWSSWWWK...',
  '..KWWwWWWWwWWK..',
  '..KAAwWWWWwAAK..',
  '..KAAwWWWWwAAK..',
  '..KSSKWWWWKSSK..',
  '..KWWWWWWWWWWK..',
];

const BODY_HUNCH = [
  '..KKKWWSSWWK....',
  '.KWWWWWWSWWWK...',
  '.KWWWWwWWWwWWK..',
  '..KAAwWWWWwAAK..',
  '..KAAwWWWWwAAK..',
  '..KSSKwwwwKSSK..',
  '...KKPPPPPPKK...',
];

const LEGS_IDLE = [
  '....KPPKKPPK....',
  '....KLLKKLLK....',
  '....KBBKKBBK....',
];

const LEGS_STRIDE = [
  '...KPPK..KPPK...',
  '..KLLK....KLLK..',
  '..KBBK....KBBK..',
];

const SKIN = { S: '#f0c29b', s: '#d29a72' };

// Clothes swapped in for the winter level, whoever you play.
const WINTER = {
  W: '#c43b3b', w: '#912a2a', A: '#c43b3b',
  P: '#3a3f55', L: '#3a3f55', B: '#2a1f18',
};

const CHARACTERS = {
  gutten: {
    title: 'A · Gutten (1950-tallet)',
    name: 'Gutten',
    blurb: 'Matches the story: dark curly mop, big grin, white shirt, short trousers, barefoot "over myrene".',
    quote: '«Rokjikjin itj å gløm!»',
    head: [
      '....KKKKKKK.....',
      '...KHhHHHhHKK...',
      '..KHHHHhHHHHHK..',
      '.KHhHHHHHHhHHHK.',
      '.KHHHHHHHHHHHHK.',
      '.KHHHhHHHHHHHHK.',
      '.KHHHSHHSHHSHHK.',
      '.KHHSSSSSSSSSSK.',
      '.KHSsSSKSSSKSSK.',
      '..KSsSSKSSSKSK..',
      '..KSSSSSSSsSSK..',
      '..KSSSKTTTKSSK..',
      '...KSSSKKKSSK...',
      '....KKSSSSKK....',
    ],
    pal: {
      ...SKIN, H: '#3b2619', h: '#5c3d28', T: '#ffffff',
      W: '#efebe0', w: '#c8c1b0', A: '#efebe0',
      P: '#4b4f63', L: '#f0c29b', B: '#d29a72',
    },
  },

  syttitall: {
    title: 'B · Syttitallet',
    name: 'Syttitallet',
    blurb: 'From photo 2: curly reddish hair, beard, gold-rimmed glasses, rust shirt and jeans. Not part of the 50s story, but fun.',
    quote: '«Needles and Pins!»',
    head: [
      '...KKKKKKKKKK...',
      '..KHhHHHHhHHHK..',
      '.KHHHHhHHHHHhHK.',
      'KHHhHHHHHHHHHHHK',
      'KHHHHHHHHhHHHHHK',
      'KHHHHSSHSSHSSHHK',
      'KHHHSSSSSSSSSSHK',
      'KHHsGGGGSGGGGSHK',
      'KHHsGKSGSGKSGSHK',
      '.KHSSSSSSSSsSSK.',
      '.KHRSSSSSSSSRRK.',
      '.KHRRKTTTKRRHK..',
      '..KHRRRKKKRRRK..',
      '...KKRRRRRRKK...',
    ],
    pal: {
      ...SKIN, H: '#8a3d1d', h: '#c0662f', R: '#a5582c', G: '#c9a24f', T: '#ffffff',
      W: '#b5532a', w: '#873b1b', A: '#b5532a',
      P: '#3d5a8a', L: '#3d5a8a', B: '#4a3222',
    },
  },

  bestefar: {
    title: 'C · Ingjald i dag',
    name: 'Ingjald i dag',
    blurb: 'From photo 3: bucket hat, round black glasses, pink/black striped tee, khaki suspenders, denim shorts.',
    quote: '«...lever fortsatt sterkt i minnet.»',
    head: [
      '.....KKKKKK.....',
      '....KCCCcCCK....',
      '...KCCCCCCCcK...',
      '.KKCCCCCCCCCCKK.',
      'KCCCCCCCCCCCCCCK',
      '.KKKKKKKKKKKKKK.',
      '..KgSSSSSSSSSK..',
      '..KgSKKKSKKKSK..',
      '..KgsKQKKKQKSK..',
      '..KgSKKKSKKKSK..',
      '..KSSSSSSsSSSK..',
      '..KSSSKSSSKSSK..',
      '...KSSSKKKSSK...',
      '....KKSSSSKK....',
    ],
    pal: {
      ...SKIN, C: '#ece3c4', c: '#c7bb93', g: '#d8d8d8', Q: '#bcd3dc',
      W: '#f2a9c0', w: '#2a2630', A: '#f0c29b', U: '#a8925c',
      P: '#8fb0d6', L: '#f0c29b', B: '#6b4a33',
    },
    stripes: ['#f2a9c0', '#2a2630'],
    suspenders: [6, 9],
    topHat: { C: '#ece3c4', c: '#c7bb93' },
  },
};

const NPCS = {
  far: {
    name: 'Far',
    topHat: { C: '#6b6b72', c: '#3a3a40' },
    head: [
      '....KKKKKKK.....',
      '...KFFFfFFFK....',
      '...KFFFFFFFK....',
      '...KffffffffK...',
      '.KKFFFFFFFFFFKK.',
      '.KKKKKKKKKKKKKK.',
      '..KhSSSSSSSSSK..',
      '..KhSSSSSSSSSK..',
      '..KhSsKSSSKSSK..',
      '..KsSSSSSSsSSK..',
      '..KSSSSSSSsSSK..',
      '..KSSSSKKKKSSK..',
      '...KSSSSSSSSK...',
      '....KKSSSSKK....',
    ],
    pal: {
      ...SKIN, F: '#6b6b72', f: '#3a3a40', h: '#7a6a58', H: '#7a6a58',
      W: '#7a6a55', w: '#5c4f3f', A: '#7a6a55',
      P: '#9a9282', L: '#9a9282', B: '#2b2018',
    },
  },
  ranum: {
    name: 'Ranum',
    head: [
      '....KKKKKKK.....',
      '...KHHHHHHHK....',
      '..KHHhhhhHHHK...',
      '..KHHHHHHHHHK...',
      '.KHSSSSSSSSSSK..',
      '.KSSSSSSSSSSSK..',
      '.KSSSSSSSSSSSK..',
      '.KSSKKSSSKKSSK..',
      '.KsSSSSSSSSSSK..',
      '.KsrrSSSSSSrrK..',
      '.KSSKSSSSSSKSK..',
      '.KSSSKTTTTKSSK..',
      '..KSSSKKKKSSK...',
      '...KKKSSSKKK....',
    ],
    pal: {
      ...SKIN, H: '#5a4632', h: '#7d6448', r: '#e8908a', T: '#ffffff',
      W: '#2e3a4f', w: '#1f2838', A: '#2e3a4f',
      P: '#2e3a4f', L: '#2e3a4f', B: '#1b1a22',
    },
  },
  morten: {
    name: 'Morten Namsvatn',
    topHat: { C: '#4a4f3a', c: '#5f664b' },
    body: BODY_HUNCH,
    head: [
      '................',
      '....KKKKKKK.....',
      '...KCCCCcCCK....',
      '..KCCCCCCCCCK...',
      '..KCCCCCCCCCKKKK',
      '..KKKKKKKKKKKKK.',
      '..KgSSSSSSSSSK..',
      '..KgSgggSSgggK..',
      '..KgSsKSSSKSSK..',
      '..KgSSSSSSsSSK..',
      '..KgGGSSSSSGGK..',
      '..KGGGGKKKGGGK..',
      '...KGGGGGGGGK...',
      '....KKGGGGKK....',
    ],
    pal: {
      ...SKIN, C: '#4a4f3a', c: '#5f664b', g: '#bdb8ad', G: '#cfcac0',
      W: '#6e7a5a', w: '#525c42', A: '#6e7a5a',
      P: '#4a3f33', L: '#4a3f33', B: '#2a1f18',
    },
  },
  eirik: {
    name: 'Eirik',
    head: [
      '....KKKKKKK.....',
      '...KHHHHHHHK....',
      '..KHHhHHHHHHK...',
      '..KHHHHHHhHHHK..',
      '..KHHHHHHHHHHK..',
      '..KHHHHHHHHHHK..',
      '..KHHHHHHHHHHK..',
      '..KHSSSSSSSSSK..',
      '..KsGGGGSGGGGK..',
      '..KsGKSGSGKSGK..',
      '..KSGGGGSGGGGK..',
      '..KSSSKTSTKSSK..',
      '...KSSSKKKSSK...',
      '....KKSSSSKK....',
    ],
    pal: {
      ...SKIN, H: '#6b4a30', h: '#8a6442', G: '#c9d3d8', T: '#ffffff',
      W: '#7d8a96', w: '#5e6a75', A: '#7d8a96',
      P: '#4b4f63', L: '#f0c29b', B: '#d29a72',
    },
  },
  baker: {
    name: 'Bakeren',
    head: [
      '...KKKKKKKKK....',
      '..KCCCCCCCCCK...',
      '..KCCcCCCcCCK...',
      '..KCCCCCCCCCK...',
      '...KCCCCCCCK....',
      '...KcccccccK....',
      '..KhSSSSSSSSSK..',
      '..KhSSSSSSSSSK..',
      '..KhSsKSSSKSSK..',
      '..KsSSSSSSsSSK..',
      '..KSrSSSSSSrSK..',
      '..KSSMMMMMSSSK..',
      '...KSSKKKSSK....',
      '....KKSSSSKK....',
    ],
    pal: {
      ...SKIN, C: '#ffffff', c: '#d8d8dc', h: '#6a4a32', r: '#f0a090', M: '#6a4a32',
      W: '#f4f2ec', w: '#d4d0c6', A: '#f4f2ec',
      P: '#5a5a66', L: '#5a5a66', B: '#2a1f18',
    },
  },
  eiliv: {
    name: 'Eiliv',
    topHat: { C: '#c8402e', c: '#ffffff' },
    head: [
      '.......KK.......',
      '......KrrK......',
      '....KKKKKKKK....',
      '...KRRRRRRRRK...',
      '..KRRRRRRRRRRK..',
      '..KQQQQQQQQQQK..',
      '..KHSSSSSSSSSK..',
      '..KHSSSSSSSSSK..',
      '..KHSsKSSSKSSK..',
      '..KSSSSSSSsSSK..',
      '..KSSSSSSSSSSK..',
      '..KSSSKSSSKSSK..',
      '...KSSSKKKSSK...',
      '....KKSSSSKK....',
    ],
    pal: {
      ...SKIN, r: '#ffffff', R: '#c8402e', Q: '#f2efe6', H: '#5a3c26',
      W: '#4f7d5a', w: '#3a5e43', A: '#4f7d5a',
      P: '#3a3f55', L: '#3a3f55', B: '#2a1f18',
    },
  },
  froydis: {
    name: 'Frøydis',
    body: BODY_DRESS,
    head: [
      '....KKKKKKK.....',
      '...KHHhHHHHK....',
      '..KHHHHHHHhHK...',
      '.KHHHHHHHHHHHK..',
      '.KHHhHHHHHHHHK..',
      '.KHHHSSHSSSSHK..',
      '.KHHSSSSSSSSSK..',
      '.KHHSSSSSSSSSK..',
      '.KHHSsKSSSKSSK..',
      '.KHHSSSSSSsSSK..',
      '.KHHSSSSSSSSSK..',
      '.KHHSSKTTTKSSK..',
      '..KHKSSKKKSSK...',
      '...K.KKSSSKK....',
    ],
    pal: {
      ...SKIN, H: '#8a4a2a', h: '#a8623a', T: '#ffffff',
      W: '#2e3f6b', w: '#1f2c4f', A: '#f0c29b',
      P: '#2e3f6b', L: '#f0c29b', B: '#5a3a22',
    },
  },
};

// Small sprites: enemies (two frames, facing right) and items.
const ENEMY_GRIDS = {
  mygg: {
    pal: { w: '#cfe3ef', r: '#b8323a' },
    frames: [[
      '.ww....ww..',
      '..ww..ww...',
      '...wKKw....',
      '..KKrrKKKKK',
      '...KKKK....',
      '..K..K.K...',
    ], [
      '...........',
      '...........',
      '...KKK.....',
      '..KKrrKKKKK',
      '.wwKKKKww..',
      'wwK..K.Kww.',
    ]],
  },
  kvalme: {
    pal: { g: '#a6c96a', G: '#c8e08e', d: '#6f8f3a' },
    frames: [[
      '....KKKKK.....',
      '..KKGGGGGKK...',
      '.KGGggggggGK..',
      'KgggKggggKgggK',
      'KggggggggggggK',
      'KgggdKdKdKgggK',
      '.KgggggggggggK',
      '..KKggggggKK..',
      '....KKKKKK....',
    ], [
      '..............',
      '....KKKKK.....',
      '..KKGGGGGKK...',
      '.KGGggggggGKK.',
      'KgggKggggKgggK',
      'KggggggggggggK',
      'KgggKdKdKdgggK',
      '.KKgggggggggK.',
      '...KKKKKKKKK..',
    ]],
  },
  vaak: {
    pal: { b: '#7a5232', p: '#e8d8b8', y: '#e0b020' },
    frames: [[
      '....KKKK............',
      '....KbbbbK..........',
      '.....KbbbbK.........',
      '......KbbbbK....KKK.',
      'KKK....KbbbbKKKKbEbK',
      'KbbKKKKppppppppbbbKy',
      '.KbbbbbppppppppbbK..',
      '..KKKbbbbbbbbbbKK...',
      '.....KKKKKKKKKK.....',
      '....................',
    ], [
      '....................',
      '................KKK.',
      'KKK....KKKKKKKKKbEbK',
      'KbbKKKKppppppppbbbKy',
      '.KbbbbbppppppppbbK..',
      '..KKKbbbbbbbbbbKK...',
      '......KbbbbbbK......',
      '.....KbbbbbbK.......',
      '....KbbbbbK.........',
      '....KKKKK...........',
    ]],
  },
  lemen: {
    pal: { k: '#3a2a20', y: '#d9a84a' },
    frames: [[
      '...KKKK...',
      '..KkkkkKK.',
      '.KkkkkkEkK',
      'KyyykkkkkK',
      'KyyyyyyyK.',
      '.KKKKKKKK.',
      '..K.K.K...',
    ], [
      '...KKKK...',
      '..KkkkkKK.',
      '.KkkkkkEkK',
      'KyyykkkkkK',
      'KyyyyyyyK.',
      '.KKKKKKKK.',
      '.K.K.K....',
    ]],
  },
  rev: {
    pal: { o: '#d9732f', w: '#f2ece0' },
    frames: [[
      '..........K..K..',
      '.........KoKKoK.',
      '.........KooooK.',
      'KK.......KoEooK.',
      'KwK......KooooKK',
      '.KoKKKKKKKoooowK',
      '..KoooooooooowK.',
      '..KoooooooooK...',
      '..KoKoKKKKoKoK..',
      '..KK.KK..KK.KK..',
    ], [
      '..........K..K..',
      '.........KoKKoK.',
      '.........KooooK.',
      'KK.......KoEooK.',
      'KwK......KooooKK',
      '.KoKKKKKKKoooowK',
      '..KoooooooooowK.',
      '..KoooooooooK...',
      '...KoK.KK.KoK...',
      '...KK..KK..KK...',
    ]],
  },
};

const ITEM_GRIDS = {
  fisk: {
    pal: { g: '#7d9a6a', r: '#c8473a', w: '#e9e4d0' },
    rows: [
      '..KKKKKK....',
      '.KggggggK..K',
      'KgEgrgrggKKK',
      'KggggggrgggK',
      'KwwwwwwwwKKK',
      '.KwwwwwwK..K',
      '..KKKKKK....',
    ],
  },
  molte: {
    pal: { o: '#e89a2e', O: '#f6c35a', G: '#4f8a3a' },
    rows: [
      '.G.G.G.',
      '..GGG..',
      '.KoOoK.',
      'KoOoOoK',
      'KOoOoOK',
      '.KoOoK.',
      '..KKK..',
    ],
  },
  tekake: {
    pal: { c: '#e2b46a', C: '#f3d18e', d: '#a8733a' },
    rows: [
      '...KKKKKKKK...',
      '.KKccCccCccKK.',
      'KccCccccccCccK',
      'KcccccCccccccK',
      'KddddddddddddK',
      '.KKddddddddKK.',
      '...KKKKKKKK...',
    ],
  },
  geitost: {
    pal: { l: '#d99a58', b: '#b8733a' },
    rows: [
      '...KKKKKKK.',
      '..KlllllllK',
      '.KlllllllKK',
      'KKKKKKKKKbK',
      'KbbbbbbbKbK',
      'KbbbbbbbKbK',
      'KbbbbbbbKbK',
      'KbbbbbbbKK.',
      'KKKKKKKKK..',
    ],
  },
  donkraft: {
    pal: { m: '#8a8f98', M: '#5c616b' },
    rows: [
      '...KKKKKK...',
      '...KmmmmK...',
      '....KmmK....',
      '....KMmK.KKK',
      '....KmMKKmmK',
      '....KMmK.KKK',
      '...KmmmmK...',
      '..KmmmmmmK..',
      '..KMMMMMMK..',
      '.KmmmmmmmmK.',
      'KmmmmmmmmmmK',
      'KKKKKKKKKKKK',
    ],
  },
  ris: {
    pal: { g: '#6aa84f', G: '#8cc66a', w: '#efe9dc', r: '#b03a2e' },
    rows: [
      '.g.gg.g...',
      'ggGgGggg..',
      '.gGgggGgg.',
      '..ggGgg...',
      '...KwK....',
      '...KwK....',
      '..KwrwK...',
      '...KwK....',
      '...KwK....',
      '...KKK....',
    ],
  },
  rype: {
    pal: { w: '#f4f4f6', r: '#d8322e', y: '#4a4a4a' },
    rows: [
      '.......KKK..',
      '......KwrwK.',
      '......KwEwKy',
      '..KKKKwwwwK.',
      '.KwwwwwwwwK.',
      'KwwwwwwwwK..',
      'KKwwwwwwK...',
      '..KKKKKK....',
      '...K..K.....',
    ],
  },
  heart: {
    pal: { r: '#d8323a', R: '#f27a7a' },
    rows: [
      '.KK.KK.',
      'KRrKrrK',
      'KrrrrrK',
      '.KrrrK.',
      '..KrK..',
      '...K...',
    ],
  },
  heartEmpty: {
    pal: { r: '#4a3a44' },
    rows: [
      '.KK.KK.',
      'KrrKrrK',
      'KrrrrrK',
      '.KrrrK.',
      '..KrK..',
      '...K...',
    ],
  },
};

// Top-down figures (16x16, facing up) for the Frogger chapter.
const TOP_HAIR = [
  '.....KKKKKK.....',
  '....KHHHHHHK....',
  '...KHHhHHHHHK...',
  '...KHHHHHhHHK...',
  '...KHHHHHHHHK...',
  '...KSHHHHHHSK...',
  '....KHHHHHHK....',
];
const TOP_HAT = [
  '...KKKKKKKKKK...',
  '..KCCCCCCCCCCK..',
  '.KCCCcccccCCCCK.',
  '.KCCcccccccCCCK.',
  '.KCCCcccccCCCCK.',
  '..KCCCCCCCCCCK..',
  '...KKKKKKKKKK...',
];
const TOP_BODY = [
  '..KKKKKKKKKKKK..',
  '.KWWWWWWWWWWWWK.',
  'KSWWWWWWWWWWWWSK',
  'KSKWWWWWWWWWWKSK',
  '.K.KWWWWWWWWK.K.',
  '...KWWWWWWWWK...',
];
const TOP_LEGS = [['...KPPPKKPPPK...', '....KKK..KKK....', '................'],
                  ['..KPPK....KPPK..', '..KKK......KKK..', '................']];

// Returns [standing, hopping] canvases.
function buildTopDown(def) {
  const head = def.topHat ? TOP_HAT : TOP_HAIR;
  const pal = { ...def.pal, ...(def.topHat || {}) };
  if (!pal.h) pal.h = pal.H;
  return TOP_LEGS.map(legs => gridToCanvas([...head, ...TOP_BODY, ...legs], pal, (ch, x, y) =>
    def.stripes && ch === 'W' && y >= 7 ? def.stripes[y % 2] : null));
}

const OUTLINE = '#1b1a22';

// Generic grid → canvas. Short rows are padded with transparency.
function gridToCanvas(rows, pal, colorAt) {
  const w = Math.max(...rows.map(r => r.length));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = rows.length;
  const ctx = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const color = (colorAt && colorAt(ch, x, y)) || pal[ch] || (ch === 'K' || ch === 'E' ? OUTLINE : null);
    if (!color) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  }));
  return c;
}

function buildRows(def, legs, opts = {}) {
  const rows = [...def.head, ...(def.body || BODY), ...legs].map(r => r.split(''));
  if (def.suspenders && !opts.winter) {
    for (let y = 14; y < 20; y++) for (const x of def.suspenders) rows[y][x] = 'U';
  }
  return rows;
}

function rowsToCanvas(rows, def, opts = {}) {
  const pal = opts.winter ? { ...def.pal, ...WINTER } : def.pal;
  const stripes = !opts.winter && def.stripes;
  return gridToCanvas(rows.map(r => r.join('')), pal, (ch, x, y) =>
    stripes && y >= 14 && y < 20 && (ch === 'W' || ch === 'w') ? stripes[y % 2] : null);
}

// Returns { def, idle, jump, walk: [frames] } as offscreen canvases.
function buildHuman(def, opts = {}) {
  const idle = rowsToCanvas(buildRows(def, LEGS_IDLE, opts), def, opts);
  const stride = rowsToCanvas(buildRows(def, LEGS_STRIDE, opts), def, opts);
  return { def, idle, jump: stride, walk: [stride, idle, stride, idle] };
}

function buildCharacter(key) {
  return buildHuman(CHARACTERS[key]);
}
