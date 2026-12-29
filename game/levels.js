// Level data. Coordinates are in tiles (16px). For things that stand on the
// ground, `ty` is the ground row they stand on (their feet touch its top).

class LevelBuilder {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.tiles = Array.from({ length: h }, () => Array(w).fill('.'));
    this.ents = [];
    this.start = { tx: 2, ty: h - 3 };
  }
  fill(x0, x1, y0, y1, c) {
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++) this.tiles[y][x] = c;
    return this;
  }
  // Solid from row `top` to the bottom, x1 exclusive.
  ground(x0, x1, top, c = '#') { return this.fill(x0, x1, top, this.h - 1, c); }
  block(x0, x1, row, c = 'S') { return this.fill(x0, x1, row, row, c); }
  plat(x0, x1, row) { return this.fill(x0, x1, row, row, '='); }
  water(x0, x1, top) { return this.fill(x0, x1, top, this.h - 1, '~'); }
  gap(x0, x1) { return this.fill(x0, x1, 0, this.h - 1, '.'); }
  begin(tx, ty) { this.start = { tx, ty }; return this; }
  // Walkable terrain from (x, row): ['flat', n], ['up', n] (45° slope rising right),
  // ['down', n], ['step', k] (k-tile ledge up), ['mat', 'S'] (switch to rock).
  terrain(x, row, segs) {
    let mat = '#';
    for (const [kind, n] of segs) {
      if (kind === 'mat') { mat = n; continue; }
      if (kind === 'step') { row -= n; continue; }
      for (let i = 0; i < n; i++) {
        if (kind === 'flat') this.ground(x, x + 1, row, mat);
        if (kind === 'up') { this.ground(x, x + 1, row, mat); this.tiles[row - 1][x] = '/'; row--; }
        if (kind === 'down') { row++; this.ground(x, x + 1, row, mat); this.tiles[row - 1][x] = '\\'; }
        x++;
      }
    }
    return { x, row };
  }
  add(e) { this.ents.push(e); return this; }

  npc(tx, ty, id, quotes, props = {}) { return this.add({ type: 'npc', id, tx, ty, quotes, ...props }); }
  item(tx, ty, kind) { return this.add({ type: 'item', kind, tx, ty }); }
  enemy(kind, tx, ty, props = {}) { return this.add({ type: 'enemy', kind, tx, ty, ...props }); }
  decor(kind, tx, ty, props = {}) { return this.add({ type: 'decor', kind, tx, ty, ...props }); }
  goal(kind, tx, ty, props = {}) { return this.add({ type: 'goal', kind, tx, ty, ...props }); }
  flag(tx, ty) { return this.add({ type: 'flag', tx, ty }); }
  // Doors link areas: a door with to: 'x' leads to room x, rooms lead back with to: 'main'.
  door(tx, ty, to, props = {}) { return this.add({ type: 'door', tx, ty, to, ...props }); }
  boat(tx0, tx1, row, props = {}) { return this.add({ type: 'plat', tx0, tx1, row, ...props }); }
  // Triggers fire once when the player enters the column (or rect, if th given).
  say(tx, text, props = {}) { return this.add({ type: 'say', tx, ty: 0, tw: 1, th: this.h, text, ...props }); }
  narr(tx, text, props = {}) { return this.add({ type: 'narr', tx, ty: 0, tw: 1, th: this.h, text, ...props }); }

  done() { return { w: this.w, h: this.h, tiles: this.tiles, ents: this.ents, start: this.start }; }
}

const THEMES = {
  road: {
    sky: ['#5f9fd6', '#d4eaf4'], sun: { x: 260, y: 26, r: 9, c: '#fff4c4' },
    far: '#8ea2b8', farSnow: '#e8eef4', mid: '#5f8f5c', near: '#3e6b45',
    peaks: ['gudfjell'],
    top: '#6ea043', top2: '#8cc05a', dirt: '#7a5a3a', dirt2: '#5e4129',
    stone: '#8b8f96', stone2: '#b0b4ba', stone3: '#62666d',
    water: '#3f7fb0', water2: '#8fc0e0',
    clouds: true,
  },
  evening: {
    sky: ['#5a68a8', '#f6c08a'], sun: { x: 230, y: 96, r: 12, c: '#ffd890' },
    far: '#7a6a8a', farSnow: '#f2d8d0', mid: '#4d6a58', near: '#2f4a3a',
    peaks: ['kvigtind'],
    top: '#5e8a3a', top2: '#86b05a', dirt: '#6a4a32', dirt2: '#4e3424',
    stone: '#857f8a', stone2: '#a8a2ad', stone3: '#5e5862',
    water: '#4a6a9a', water2: '#f6c08a',
    clouds: true, swarm: true,
  },
  summer: {
    sky: ['#4f94d4', '#cfe6f2'], sun: { x: 70, y: 24, r: 9, c: '#fff6c8' },
    far: '#8a9cb4', farSnow: '#eef2f6', mid: '#5a8a52', near: '#3a6440',
    peaks: ['rokjikjin', 'kvigtind'],
    top: '#6aa040', top2: '#8cc05a', dirt: '#6e5236', dirt2: '#543c26',
    stone: '#8b8f96', stone2: '#b0b4ba', stone3: '#62666d',
    water: '#3a78ae', water2: '#9ccbe8',
    clouds: true,
  },
  rain: {
    sky: ['#5e6874', '#a4acb4'],
    far: '#7a8490', mid: '#56705a', near: '#3a5040',
    peaks: ['rokjikjin'],
    top: '#5a8a3a', top2: '#76a24e', dirt: '#5e4632', dirt2: '#46342a',
    stone: '#7d8188', stone2: '#9a9ea4', stone3: '#5a5e64',
    water: '#4a6478', water2: '#b4c4d0',
    clouds: true, cloudCount: 9, cloudColor: 'rgba(120,128,138,0.9)',
    weather: 'rain', wind: true,
  },
  night: {
    sky: ['#0c1230', '#2a3a6a'], sun: { x: 250, y: 34, r: 7, c: '#f2f0dc' }, stars: true,
    far: '#1e2840', mid: '#18283a', near: '#101c28',
    peaks: ['rokjikjin'],
    top: '#2e4a2a', top2: '#3e5e36', dirt: '#3a2a1e', dirt2: '#2a1e14',
    stone: '#4a4e58', stone2: '#5e626c', stone3: '#34373e',
    water: '#1a2a48', water2: '#4a6a9a',
    dark: 0.72,
  },
  mountain: {
    sky: ['#3f7fc8', '#d4e8f6'], sun: { x: 60, y: 30, r: 9, c: '#fff6c8' },
    far: '#9aaabb', farSnow: '#f4f8fb', mid: '#6a8a6a', near: '#4a6a4a',
    peaks: ['kvigtind'],
    top: '#7a9a4a', top2: '#9ab866', dirt: '#6a5a4a', dirt2: '#504438',
    stone: '#8a8e94', stone2: '#aeb2b8', stone3: '#64686e',
    water: '#3a78ae', water2: '#9ccbe8',
    clouds: true,
  },
  dusk: {
    sky: ['#3a3a6a', '#e89a6a'], sun: { x: 280, y: 104, r: 11, c: '#ffc070' },
    far: '#6a5a7a', farSnow: '#f0d0c8', mid: '#45604e', near: '#2a4032',
    peaks: ['kvigtind', 'rokjikjin'],
    top: '#5e8a3a', top2: '#86b05a', dirt: '#5e4430', dirt2: '#463222',
    stone: '#7a7680', stone2: '#9a96a0', stone3: '#56525c',
    water: '#3a5a8a', water2: '#e8a878',
    clouds: true, swarm: true,
    darkRamp: [101 * 16, 140 * 16, 0.85],
  },
  winter: {
    sky: ['#8ab0d8', '#eef4f8'], sun: { x: 250, y: 40, r: 8, c: '#fffbe8' },
    far: '#a8b8c8', farSnow: '#ffffff', mid: '#dfe8ee', near: '#3a5a4a',
    peaks: ['kvigtind', 'rokjikjin'],
    top: '#f4f8fb', top2: '#ffffff', dirt: '#7a6a5a', dirt2: '#5e5044',
    stone: '#8a8e96', stone2: '#aeb2ba', stone3: '#64686e', snowCap: true,
    water: '#1e4a6a', water2: '#bfe3f2',
    weather: 'snow', winter: true,
  },
  bakeri: {
    indoor: true,
    wall: '#f0e2c4', wall2: '#e8d6b2', wainscot: '#8a5a32', wainscot2: '#6a4224',
    top: '#a8743e', top2: '#c99a62', dirt: '#8a5a32', dirt2: '#6a4224',
    stone: '#8b8f96', stone2: '#b0b4ba', stone3: '#62666d',
    water: '#3f7fb0', water2: '#8fc0e0',
  },
};

// Hans Gaare's song about Godfisktjønna, one verse per chapter.
const VERSE = {
  rakfisk: [
    'Ha du verre oppmed Godfesktjønna når dæm lægg’n rak,',
    'Feite fesken må i dunken og bli liggan flak på flak.',
    'Det som vidar sjer med fesken, det kainn ingen rett forstå,',
    'Men når det li fram i mot jula, kjem dæm reinnan heile kula',
    'Og dæm sekle for å få. Å-å-å deinn Godfestjønna.',
  ],
  mat: [
    'Ha du verre oppmed Godfesktjønna når dæm sett frem fat.',
    'Da først ha du kjent en okjent løst, en grådig løst på mat.',
    'For der et du mer einn nån koinn tru, einn slekta di koinn an.',
    'Store min kor du kainn gravl inn, du bli sju tomm inn på navlinn,',
    'og du smatte som et ban. Å-å-å deinn Godfestjønna.',
  ],
  gamme: [
    'Ha du verre oppme Godfestjønna seint ein gammekveld,',
    'Når det brinn og glør på gruva og du fesk i gloa heill.',
    'Utestengt e væla roinnt dæ, roinne himmeln kuns e dinn.',
    'Glømt e plikt og kulturvane, du bli reine naturbane',
    'Hælta bon og hælta finn. Å-å-å deinn Godfesktjønna.',
  ],
  fjell: [
    'Ha du verre oppmed Godfesktjønna, da har du sjett mangt,',
    'Som fekk hjartkul’n te å røras, kanskje auget å bli blankt.',
    'For der sjer du vidt i fjella slik at du kann berre drøm:',
    'Stein- og Nurs- og Dergatoppen, Kvigtind e no likvæl knoppen,',
    'Rokjikjin itj å gløm! Å-å-å deinn Godfesktjønna!',
  ],
  vinter: [
    'Ha du verre oppmed Godfesktjønna Fimbulsvinters tid,',
    'Da når termometeret sprekk og det e komman kuns på ski.',
    'Oinner kvite selketeppet søv alt fjell, der myggen beit.',
    'Men sjøl da med snø i glisen får du fesken opp på isen,',
    'og du frys dæ mesta heit. Å-å-å deinn Godfestjønna!',
  ],
  slutt: [
    'Ha du verre oppmed Godfesktjønna, ha du kjære venn?',
    'Å, da lengte du nok atter dit igjen, igjen, igjen.',
    'For der e det fritt og hærleg, der fins vatn, fisk og fred.',
    'Stuggu lyse millom tellom, det e sus frå Børgefjellom,',
    'Prima godt å vårrå te. Å-å-å den Godfesktjønna!',
  ],
};

const EPILOGUE = {
  kicker: 'Etterord',
  title: 'Det lever fortsatt sterkt i minnet',
  paras: [
    'Seinere i livet har jeg besøkt dette fjellområdet noen få ganger, men aldri ved Godfisktjønna. Nå er Ranum og far døde for lenge siden, og også Eiliv. Ranumfamilien har solgt eiendommen og hytta, nye generasjoner ønsker andre opplevelser.',
    'Men naturen, og alle de spennende opplevelsene som betød så mye for oss som ferierte der i barndom og tidlig ungdom, lever fortsatt sterkt i minnet.',
  ],
  verse: VERSE.fjell,
  note: '(Sangen er skrevet av faren min, Hans Gaare.)',
};

const LEVELS = [
  {
    id: 'reisa',
    map: { view: 'region', roads: true, route: ['steinkjer', 'grong', 'skorovatn', 'royrvik', 'namsvatnR'], caption: 'Steinkjer – Grong – Skorovatn – langs Tunnsjøen og Limingen – Røyrvik – Namsvatnet. Hele dagen gikk med til denne reisa.' },
    title: 'Reisa oppover',
    theme: THEMES.road,
    intro: [
      'Allerede i mellomkrigstida hadde far og hans gode venn Jon Ranum feriert ved det idylliske og fiskerike vannet med det beskrivende navnet Godfisktjønna.',
      'Reisa oppover var en opplevelse for seg. Hele dagen gikk med, på veier som var betydelig dårligere enn dagens standard. Bilsyketabletter var en nødvendighet for oss barn.',
    ],
    hint: 'Gå inn i bakeriet i Steinkjer (↓ ved døra) og hent tekaka. Ta med den og geitosten fra Rørvik fram til fjellgården til Morten Namsvatn. Pass deg for bilsyken!',
    outro: [
      'Morten Namsvatn var en tettvokst fjellgubbe med kul på ryggen etter et langt og slitsomt liv. Han hadde en spesiell dialekt, en blanding av helgelandsdialekt og trøndersk, iblanda svensk tonefall.',
      'Hans største skyteprestasjon var imidlertid da han klarte å felle en ulv på 400 meters hold.',
    ],
    req: { tekake: 1, geitost: 1 },
    reqMsg: '«Vi må ha med tekaka og geitosten!»',
    winSay: '«Så kom vi da endelig til målet for bilturen!»',
    build() {
      const b = new LevelBuilder(150, 12);
      b.begin(5, 9);
      b.ground(0, 26, 9);
      b.decor('car', 0, 9);
      b.narr(6, 'Reisa oppover var en opplevelse for seg. «Se framover!» fikk vi stadig høre – det skulle hjelpe mot kvalmen.');
      b.npc(9, 9, 'far', ['«Se framover!»', '«Steinkjer-tekaka skal visstnok være landets beste!»']);
      b.npc(4, 9, 'eirik', ['«Kvalmen ligger hele tida på lur…»']);

      // Steinkjer: rebuilt after the bombing, so only new buildings.
      b.decor('sign', 12, 9, { label: 'STEINKJER' });
      b.narr(13, 'Steinkjer hadde blitt bomba under krigen og hadde derfor bare nye bygninger i sentrum.');
      b.decor('house', 14, 9);
      b.decor('bakery', 19, 9, { label: 'BAKERI' });
      b.door(20, 9, 'bakeri', { dx: 9 });
      b.enemy('kvalme', 15, 5, { range: 2 });

      b.ground(29, 48, 9);
      b.ground(38, 42, 7);
      b.enemy('kvalme', 34, 6, { range: 3 });
      b.enemy('kvalme', 45, 5, { range: 2 });
      b.decor('birch', 31, 9);
      b.decor('spruce', 43, 9);

      // Heia gjestgiveri ved Grong.
      b.ground(51, 80, 9);
      b.flag(51, 9);
      b.decor('sign', 54, 9, { label: 'HEIA GJESTGIVERI' });
      b.decor('gjestgiveri', 56, 9);
      b.npc(62, 9, 'ranum', ['«Kanskje det blir elgkarbonader med tyttebærsyltetøy?»', '«For et imponerende elghode!»']);
      b.enemy('kvalme', 67, 6, { range: 3 });

      // Skorovatn and the big lakes.
      b.decor('sign', 69, 9, { label: 'SKOROVATN' });
      b.decor('mine', 71, 9);
      b.ground(74, 76, 8, 'S');
      b.ground(76, 78, 7, 'S');
      b.ground(78, 81, 6, 'S');
      b.decor('sign', 78, 6, { label: 'TUNNSJØEN' });
      b.decor('samiflag', 80, 6);
      b.narr(79, 'Særlig imponerende var den høye Gudfjelløya i Tunnsjøen. Fantasien blomstra da vi fikk høre at det var en hellig gammel samisk offerplass.');
      b.water(81, 96, 10);
      b.ground(84, 86, 8, 'S');
      b.ground(88, 90, 7, 'S');
      b.ground(92, 94, 8, 'S');
      b.enemy('kvalme', 87, 4, { range: 2 });

      // Rørvik ysteri.
      b.ground(96, 126, 9);
      b.flag(97, 9);
      b.decor('sign', 100, 9, { label: 'RØRVIK YSTERI' });
      b.decor('ysteri', 103, 9);
      b.block(101, 103, 8);
      b.plat(103, 109, 6);
      b.item(107, 5, 'geitost');
      b.ground(114, 118, 8);
      b.enemy('kvalme', 112, 6, { range: 3 });
      b.enemy('kvalme', 121, 5, { range: 3 });
      b.ground(123, 126, 7, 'S');
      b.decor('spruce', 119, 9);

      // Morten Namsvatn's mountain farm.
      b.ground(129, 150, 9);
      b.decor('sign', 131, 9, { label: 'NAMSVATNET' });
      b.decor('birch', 145, 9);
      b.npc(134, 9, 'morten', ['«Det gjaldt å sikte etter det svarte øyet med et rødt øyenbryn over.»', '«Ei ulv på 400 meters hold!»'], { rifle: true });
      b.goal('farm', 137, 9);
      return b.done();
    },
    rooms: {
      // "Far tok en tur innom et bakeri som solgte «Steinkjer-tekak»."
      bakeri: {
        theme: THEMES.bakeri,
        build() {
          const b = new LevelBuilder(20, 12);
          b.begin(1, 9);
          b.ground(0, 20, 9);
          b.decor('doorway', 1, 9);
          b.door(1, 9, 'main', { dx: 1 });
          b.decor('plaque', 4, 5, { label: 'STEINKJER BAKERI' });
          b.decor('window', 4, 8);
          b.block(9, 14, 8, 'C');
          b.decor('kasse', 12, 8);
          b.plat(14, 19, 6);
          b.decor('breads', 14, 6);
          b.plat(7, 13, 3);
          b.decor('breads', 9, 3);
          b.item(8, 2, 'tekake');
          b.npc(16, 9, 'baker', ['«Steinkjer-tekak – visstnok landets beste!»', '«Den øverste hylla, gutt!»']);
          return b.done();
        },
      },
    },
  },
  {
    id: 'namsvatnet',
    map: { view: 'local', route: ['namsvatn', [64.996, 13.615], [65.003, 13.66], [65.002, 13.70], 'landing', 'godfisk'], caption: 'Omtrent fem kilometer innover Namsvatnet med Mortens båt, og så tre–fire hundre meter opp til Godfisktjønna.' },
    title: 'Over Namsvatnet',
    theme: THEMES.evening,
    intro: [
      'All bagasjen vår ble nå lempa ombord i Mortens store åpne trebåt. Det var omtrent fem kilometer innover Namsvatnet for å komme så nær hytta som mulig.',
      'Deretter var det tre–fire hundre meter å gå opp til Godfisktjønna, til et lite naust. Der lå to robåter som vi brukte den aller siste biten før vi var fremme.',
    ],
    hint: 'Sett fra oven! Hopp over Namsvatnet på tømmerstokker og båter, kom deg gjennom myra uten å bli spist av myggen, og kryss Godfisktjønna til hytta. Ett hopp per tastetrykk.',
    outro: [
      'Da var det blitt seint på kvelden, og myggen beit hissig.',
      'Men nå var det sommer og lyst som dagen, vi var kommet fram til vårt sommerparadis.',
    ],
    winSay: '«Vi var kommet fram til vårt sommerparadis!»',
    mode: 'frogger',
    frog: {
      // Top row is the goal. 20 columns = one screen wide.
      rows: [
        'TTTTTTTggHHHHggTTTTT',
        'TTggggggrHHHHggggTTT',
        'gggrgggggggggggggrgg',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'sssddsssssnnnsssssss',
        'gTgggfffbfffgggTgggg',
        'ggTggffffffbffggggTg',
        'gggggTgggggggbgggTgg',
        'TggbggggTggggggggggT',
        'ggggfffbfffggTggfffg',
        'gTggggggggTgggggbggg',
        'ssssssssssssssssssss',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwggrggTgggrggTggww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'wwwwwwwwwwwwwwwwwwww',
        'sssdddsssssssssddsss',
        'gggggggggggggggmmmmg',
        'gTggggggggggggTmmmmg',
      ],
      start: { tx: 9, ty: 26 },
      lanes: [
        // Godfisktjønna: rowboats (Far rows one) and drifting logs.
        { row: 3, kind: 'boat', dir: 1, speed: 0.8, len: 40, gap: 56 },
        { row: 4, kind: 'log', dir: -1, speed: 0.65, len: 64, gap: 40 },
        { row: 5, kind: 'boat', dir: 1, speed: 0.55, len: 40, gap: 72, rider: 'far' },
        { row: 6, kind: 'log', dir: -1, speed: 0.9, len: 48, gap: 52 },
        // The walk up through forest and bog: mosquito swarms and lemmings.
        { row: 8, kind: 'swarm', dir: 1, speed: 1.2, len: 16, gap: 84 },
        { row: 9, kind: 'lemen', dir: -1, speed: 0.9, len: 10, gap: 72 },
        { row: 10, kind: 'swarm', dir: 1, speed: 0.7, len: 16, gap: 52 },
        { row: 12, kind: 'swarm', dir: -1, speed: 1.0, len: 16, gap: 64 },
        { row: 13, kind: 'lemen', dir: 1, speed: 0.7, len: 10, gap: 60 },
        // Namsvatnet: logs, rowboats and Morten's big boat with the luggage.
        { row: 15, kind: 'bigboat', dir: 1, speed: 0.7, len: 64, gap: 96 },
        { row: 16, kind: 'log', dir: -1, speed: 0.5, len: 48, gap: 32 },
        { row: 17, kind: 'boat', dir: 1, speed: 0.9, len: 40, gap: 56 },
        { row: 18, kind: 'log', dir: -1, speed: 0.6, len: 64, gap: 44 },
        { row: 20, kind: 'boat', dir: -1, speed: 0.55, len: 40, gap: 48 },
        { row: 21, kind: 'log', dir: 1, speed: 0.8, len: 32, gap: 36 },
        { row: 22, kind: 'bigboat', dir: -1, speed: 0.6, len: 64, gap: 112, rider: 'morten' },
        { row: 23, kind: 'log', dir: 1, speed: 0.45, len: 48, gap: 40 },
      ],
      checkpoints: [{ row: 19, col: 6 }, { row: 14, col: 2 }, { row: 11, col: 17 }, { row: 7, col: 2 }],
      npcs: [
        { id: 'eirik', tx: 6, ty: 26, quotes: ['«Myggen beit hissig!»'] },
        { id: 'ranum', tx: 14, ty: 2, dir: 2, quotes: ['«Vi takker deg Gud for at vi får oppleve disse velsignet gode dagene her i fjellheimen.»'] },
      ],
      triggers: [
        { row: 24, text: 'All bagasjen vår ble lempa ombord i Mortens store åpne trebåt. Det var omtrent fem kilometer innover Namsvatnet.' },
        { row: 14, text: 'Deretter var det tre–fire hundre meter å gå opp til Godfisktjønna, til et lite naust.' },
        { row: 12, say: '«Myggen beit hissig!»' },
        { row: 7, text: 'Der lå to robåter som vi brukte den aller siste biten før vi var fremme.' },
        { row: 2, say: '«Nå var det sommer og lyst som dagen!»' },
      ],
    },
  },
  {
    id: 'godfisktjonna',
    map: { view: 'local', route: ['godfisk', [64.9935, 13.703], 'lomtj'], caption: 'Garnfiske i Godfisktjønna, og bambusstenger ved Lomtjønna like ved.' },
    title: 'Godfisktjønna',
    theme: THEMES.summer,
    intro: [
      'Eirik og jeg fikk tidlig være med og ro når garna skulle settes og tas opp.',
      'Garnfisken ble straks gjort opp og rensa omhyggelig. Den ble lagt ned i en åtting med salt og litt sukker, med en rund flat stein oppå for å holde den nede i laken som danna seg: Rakfisk!',
    ],
    mode: 'fishing',
    fishing: { goalGrams: 3000 },
    hint: 'Fang 3 kilo fisk til åttingen – store og små ørreter teller etter vekt, omtrent 5 fisk. Bruk slukstanga fra bergknausen. Hold ▲ / mellomrom og slipp for å kaste, hold ▲ for å sveive inn. Trykk ▲ når fisken biter – og slipp når den drar, ellers ryker snøret!',
    outro: ['Det ble mange fiskemiddager, både stekt og kokt. En gang prøvde far seg med potetklubb med innbakte ørretbiter. Det ble ingen suksess, for å si det forsiktig.'],
    verse: VERSE.rakfisk,
    req: { vekt: 3000 },
    winSay: '«Rakfisk!»',
  },

  {
    id: 'donkraften',
    map: { view: 'local', route: ['landing', 'godfisk'], caption: 'Donkraften måtte hentes nede ved Namsvatnet og bæres opp til hytta.' },
    title: 'Donkraften',
    theme: THEMES.summer,
    intro: [
      'Fundamentene til hytta skulle repareres; Ranum hadde lånt en donkraft, en stor jekk med sveiv på, for å kunne løfte på hytta for å få skifta ut noen steiner.',
      'Eirik og jeg fikk jobben med å hente den nede ved Namsvatnet. Den var så tung at vi måtte bære den mellom oss, og vi tok hvilepauser underveis.',
    ],
    hint: 'Bær donkraften sammen med Eirik opp til hytta. Den er tung – følg med på kreftene, og stå stille for å hvile når dere blir slitne!',
    outro: [
      'Slitne kom vi tilbake til hytta tidsnok til å rekke formiddagsmaten. Bordvers før og etter maten, og av og til også andakt med en liten preken av Ranum.',
      'Eirik og jeg satt mest og så ned i golvet og venta på at andakten skulle bli ferdig, slik at vi kunne springe ut til alle de spennende tingene vi kunne finne på.',
    ],
    verse: VERSE.mat,
    req: { donkraft: 1 },
    reqMsg: '«Vi må hente donkraften nede ved Namsvatnet først!»',
    winSay: '«Slitne kom vi tilbake, tidsnok til formiddagsmaten.»',
    build() {
      const b = new LevelBuilder(112, 12);
      b.begin(4, 9);
      b.water(0, 3, 10);
      b.ground(3, 12, 9);
      b.decor('sign', 5, 9, { label: 'NAMSVATNET' });
      b.item(8, 8, 'donkraft');
      b.npc(10, 9, 'eirik', ['«Den var så tung at vi måtte bære den mellom oss!»']);
      b.narr(5, 'Ranum hadde lånt en donkraft. Eirik og jeg fikk jobben med å hente den nede ved Namsvatnet.');
      b.ground(12, 20, 8);
      b.ground(20, 28, 7);
      b.ground(30, 38, 7);
      b.decor('birch', 14, 8); b.decor('spruce', 22, 7);
      b.enemy('lemen', 33, 7);
      b.ground(38, 46, 6);
      b.flag(40, 6);
      b.ground(46, 52, 5);
      b.ground(54, 60, 5);
      b.enemy('mygg', 50, 2, { range: 2 });
      b.decor('rock', 47, 5); b.decor('birch', 56, 5);
      b.ground(60, 64, 6);
      b.ground(64, 80, 7);
      b.water(70, 72, 7);
      b.enemy('lemen', 66, 7);
      b.enemy('lemen', 76, 7);
      b.decor('spruce', 74, 7);
      b.flag(77, 7); // leaves room for the carrying pair (31 px) before the step at 80
      b.ground(80, 84, 6);
      b.ground(84, 88, 5);
      b.ground(88, 112, 6);
      b.enemy('mygg', 86, 2, { range: 2 });
      b.decor('birch', 90, 6);
      b.npc(94, 6, 'ranum', [
        '«O du som metter liten fugl, velsign vår mat o Gud.»',
        '«Vi takker deg Gud for at vi får oppleve disse velsignet gode dagene her i fjellheimen i felleskap med hverandre.»',
      ]);
      b.goal('hytte', 98, 6);
      b.decor('pump', 106, 6);
      return b.done();
    },
  },

  {
    id: 'otervind',
    map: { view: 'local', route: ['godfisk', [64.9955, 13.703], 'sundtj'], caption: 'Sundtjønna lå noen hundre meter vest for Godfisktjønna. Den hadde ingen gytebekk.' },
    title: 'Otervind',
    theme: THEMES.rain,
    intro: [
      '«No e det otervind» ble det sagt. Det betød at det blåste såpass at det var høvelig store bølger ute på vannet.',
      'Sundtjønna hadde ingen gytebekk, og var dermed uten fisk. Vi satte ut fisk der hver sommer, i håp om at den skulle vokse seg stor. Enkelte dager regna det «hoppere», som Ranum kalte det.',
    ],
    hint: 'Hopp fra båtene og fang minst 5 «hoppere» – ørret som spretter opp av vannet. Se etter ringene! Bær sinkbaljen opp til Sundtjønna.',
    outro: [
      'Det var med stor spenning vi kasta sluken ut i Sundtjønna, kilosørreter var ikke uvanlig. Så en sommer var det slutt.',
      'Det var trampa opp en sti rundt vannet, og noen steder var det rester etter bål. Tjønna var fiska tom. En svensk sportsfisker hadde vært i området. Ingen i bygda visste om det fiskeoppdrettet vi drev med; Sundtjønna var kjent som ei fisklaus tjønn.',
    ],
    req: { fisk: 5 },
    reqMsg: '«Vi trenger flere settefisk i baljen!»',
    winSay: '«Vi satte ut fisk her hver sommer, i håp om at den skulle vokse seg stor.»',
    build() {
      const b = new LevelBuilder(132, 12);
      b.begin(5, 9);
      b.ground(0, 12, 9);
      b.decor('hytte', 0, 9);
      b.npc(9, 9, 'ranum', ['«No e det otervind!»', '«Det regner hoppere!»']);
      b.narr(6, 'Av og til fiska vi med oter for å skaffe settefisk. Oppi sinkbaljen slapp vi ørretene.');
      b.water(12, 50, 10);
      b.boat(12, 22, 10, { speed: 0.9 });
      b.boat(25, 35, 10, { speed: 0.9, start: 'end' });
      b.boat(37, 47, 10, { speed: 0.9 });
      b.ground(50, 132, 9);
      b.flag(51, 9);
      b.narr(54, 'Når vi hadde fått 8–10 stykker, bar vi baljen opp til Sundtjønna og slapp dem ut der.');
      b.ground(58, 64, 8);
      b.ground(64, 70, 7);
      b.ground(73, 84, 7);
      b.gap(70, 73);
      b.enemy('lemen', 76, 7);
      b.ground(84, 90, 8);
      b.decor('birch', 86, 8); b.decor('spruce', 92, 9);
      b.flag(98, 9);
      b.enemy('rev', 104, 9);
      b.decor('birch', 108, 9); b.decor('rock', 112, 9);
      b.goal('sign', 116, 9, { label: 'SUNDTJØNNA' });
      b.water(120, 132, 9);
      return b.done();
    },
  },

  {
    id: 'gammekveld',
    map: { view: 'local', route: ['godfisk', 'gamma'], caption: 'Gamma stod på den andre sida av Godfisktjønna.' },
    title: 'Gammekveld',
    theme: THEMES.night,
    music: 'godnatt',
    intro: [
      'På den andre sida av Godfisktjønna stod det ei torvgamme, bygd på tradisjonell samisk måte. Etter at hytta var ferdig, ble gamma brukt som et slags lysthus.',
      'Vi måtte fjerne gammelt bjørkeris fra jordgolvet og legge utover friskt, nyskåret ris. Det gikk med store mengder, det måtte være et tjukt lag under reinskinnene som vi satt på.',
    ],
    hint: 'Samle minst 7 bunter bjørkeris i mørket og finn veien til gamma.',
    outro: [
      'Det var en spesiell stemning når det mørkna og det bare var en glohaug igjen på grua. Vi hørte noen ubestemmelige dyre- og fuglelyder utafra.',
      'Storlommen hadde et nifst hyl som stimulerte fantasien. Praten gikk lenge, inntil vi sovna en etter en.',
    ],
    verse: VERSE.gamme,
    req: { ris: 7 },
    reqMsg: '«Vi trenger mer bjørkeris til golvet!»',
    outroSfx: 'lom',
    carryPile: 'ris',
    winSay: '«Ei frisk og god lukt av bjørkeløv og røyk!»',
    build() {
      const b = new LevelBuilder(118, 12);
      b.begin(5, 9);
      b.ground(0, 10, 9);
      b.decor('hytte', 0, 9);
      b.npc(8, 9, 'far', ['«Glømt e plikt og kulturvane!»']);
      b.narr(5, 'Det var stor stas for oss ungene å være med på utflukter til gamma.');
      b.water(10, 36, 10);
      b.boat(10, 20, 10, { speed: 0.5 });
      b.boat(23, 33, 10, { speed: 0.5, start: 'end' });
      b.enemy('mygg', 27, 6, { range: 2 });
      b.ground(36, 118, 9);
      b.flag(37, 9);
      b.narr(39, 'Vi måtte fjerne gammelt bjørkeris fra jordgolvet og legge utover friskt, nyskåret ris.');
      for (const x of [40, 46, 53, 60, 70, 79, 88, 94, 100]) b.decor('birch', x, 9);
      b.plat(42, 45, 6); b.item(43, 5, 'ris');
      b.plat(49, 53, 5); b.item(51, 4, 'ris');
      b.item(56, 8, 'ris');
      b.plat(57, 61, 6); b.item(59, 5, 'ris');
      b.water(62, 65, 9);
      b.plat(66, 70, 6); b.item(68, 5, 'ris');
      b.ground(72, 76, 7); b.item(74, 6, 'ris');
      b.flag(77, 9);
      b.narr(80, 'Storlommen hadde et nifst hyl som stimulerte fantasien.', { sfx: 'lom' });
      b.gap(84, 87);
      b.item(90, 8, 'ris');
      b.plat(94, 98, 6); b.item(96, 5, 'ris');
      b.enemy('mygg', 47, 5, { range: 2 });
      b.enemy('mygg', 63, 5, { range: 2 });
      b.enemy('mygg', 80, 4, { range: 2 });
      b.enemy('mygg', 92, 5, { range: 2 });
      b.decor('fire', 103, 9);
      b.decor('samiflag', 107, 9);
      b.npc(105, 9, 'eirik', ['«Hælta bon og hælta finn!»']);
      b.goal('gamma', 108, 9);
      return b.done();
    },
  },

  {
    id: 'rokjikjin',
    map: { view: 'local', route: ['godfisk', 'sultifisk', 'rokjikjin'], caption: 'Rokjikjin – Rovhtjetje – lå bare tre–fire kilometer unna. Det endte med at jeg tok turen aleine.' },
    title: 'Rokjikjin',
    theme: THEMES.mountain,
    intro: [
      'En egen dragning på meg hadde den nærmeste lille fjelltoppen, Rokjikjin, eller på samisk Rovhtjetje. Den stakk opp over landskapet som hodet til et troll.',
      'Jeg prøvde flere ganger å overtale de andre til å bli med på en tur dit, den lå jo bare tre–fire kilometer unna. Det endte med at jeg tok turen aleine.',
    ],
    hint: 'Klatre opp fjellsida til toppen. Steiner løsner fra steinura og kommer rullende – hopp over dem! Pass deg for fjellvåken, og vipp den store steinen på toppen ned fjellsida.',
    outro: [
      'Jeg kom meg opp til toppen og kunne nyte utsikten til alle kanter. Den var storslagen; Rokjikjin ligger i et område uten andre fjell i umiddelbar nærhet.',
      'På to sider var det loddrette stup ned fra toppen.',
    ],
    verse: VERSE.slutt,
    winSay: '«Rokjikjin itj å gløm!»',
    winCaption: 'Jeg ble frista til å velte ned en svær stein. Den pløyde ei svart fure gjennom tyrihjelmkrattet inntil den stansa mot en bjørklegg.',
    rocks: { from: 16, to: 51, every: [120, 190] },
    build() {
      const b = new LevelBuilder(114, 40);
      b.begin(3, 36);
      // The mountainside, from the birch forest at the foot to the troll head on top.
      b.terrain(0, 36, [
        ['flat', 8], ['up', 5], ['flat', 4], ['up', 3], ['step', 2], ['flat', 5], ['up', 6], ['flat', 3],
        ['up', 4], ['step', 1], ['flat', 4], ['mat', 'S'], ['up', 4], ['flat', 3], ['up', 3], ['step', 2], ['flat', 10],
        // Beyond the summit the mountain falls away again: scree first, then the
        // grassy lia below, where the stone ends up.
        ['down', 8], ['flat', 2], ['down', 6], ['flat', 3], ['mat', '#'], ['down', 7], ['flat', 2], ['down', 10], ['flat', 14],
      ]);
      b.decor('sign', 3, 36, { label: 'ROKJIKJIN' });
      for (const x of [0, 5, 13, 15]) b.decor('birch', x, x < 8 ? 36 : 31);
      b.decor('bush', 21, 26); b.decor('bush', 24, 26); b.decor('rock', 31, 20);
      for (const [x, row] of [[38, 15], [40, 15], [46, 11], [55, 6]]) b.decor('rock', x, row);
      b.narr(2, 'Rokjikjin stakk opp over landskapet som hodet til et troll. Det endte med at jeg tok turen aleine.');
      b.narr(18, 'Rokjikjin hadde ei temmelig bratt oppstigning.');
      b.narr(42, 'Mot toppen var det bare ei steinur med store steinblokker.');
      b.flag(14, 31); b.flag(32, 20); b.flag(47, 11);
      b.narr(44, 'Da ble jeg overraska av fugleskrik over hodet på meg. Det var en fjellvåk som tydeligvis var lite begeistra for å få gjester nær reiret sitt.');
      b.enemy('vaak', 46, 4, { range: 5 });
      b.say(50, '«Jeg var så bestemt på å nå toppen at jeg fortsatte!»');
      // The summit; the stone goes down the far side.
      b.goal('boulder', 57, 6);
      // Rokjikjin – Rovhtjetje – has also been a holy place for the Sámi.
      b.decor('samiflag', 53, 6);
      // At the foot: the tyrihjelm thicket the stone ploughs through, and the birch
      // that stops it.
      for (let x = 100; x <= 107; x++) b.decor('tyrihjelm', x, 37);
      b.decor('birch', 109, 37);
      b.decor('birch', 112, 37);
      return b.done();
    },
  },

  {
    id: 'renselskaret',
    map: { view: 'local', route: ['gollom', [64.962, 13.735], 'seter', 'rensel'], caption: 'Fra den leide hytta ved Gollomvatnet: molter mot Seterklumpen, og opp til fiskevannene i Renselskaret.' },
    title: 'Molter og Renselskaret',
    theme: THEMES.dusk,
    intro: [
      'Det finnes to slags mennesker; de som synes det er morsomt å plukke bær, og de som ikke kan fordra det. Jeg hører avgjort til den første kategorien.',
      'Ett år leide vi ei hytte ved Gollomvatnet. Den sommeren fikk Frøydis og jeg vår første tur opp til fiskevannene i Renselskaret. Det første vannet hadde ord på seg for å være et svært godt fiskevann med for det meste stor fisk.',
    ],
    hint: 'Sett fra oven: finn veien gjennom skogen og myra opp til Renselskaret, og plukk minst 8 molter på veien. Men pass tida – når det begynner å mørkne, må du finne tilbake til båten før det blir helt mørkt!',
    outro: [
      'Nede i skogen ble det plagsomt mørkt, og vi ble redde for at vi ikke skulle finne båten. Gollomvatnet har mange bukter og nes, og vi var ikke så kjent i dette området.',
      'Vi hadde flaks, vi gikk oss rett på båten, og ute på vannet var det lyst nok til at vi klarte å orientere oss.',
    ],
    req: { molte: 8, storfisk: 1 },
    reqMsg: '«Vi må ha med molter og storørreten!»',
    winSay: '«Vi hadde flaks, vi gikk oss rett på båten!»',
    mode: 'maze',
    maze: { cw: 12, ch: 8, seed: 1958, molter: 16 },
  },

  {
    id: 'vinter',
    map: { view: 'local', route: ['namsvatn', [64.996, 13.615], [65.003, 13.66], 'landing', 'godfisk', 'sultifisk'], caption: 'Vinterferien 1964: på snøskuter fra Namsvassbygda til hytta, og snørekjøring opp til Sultenfiskåsen.' },
    title: 'Fimbulvinter 1964',
    theme: THEMES.winter,
    music: 'vinter',
    intro: [
      'Vinterferien i 1964 ble far, Eirik og jeg invitert av Eiliv til å bli med til hytta ved Godfisktjønna. Transporten gikk innover fra Namsvassbygda på snøskuter med tilhenger.',
      'Det var en spennende og annerledes opplevelse å komme til dette kjente landskapet med masse snø. Temperaturen gikk ned til nesten minus tredve.',
    ],
    hint: 'Hent minst 4 ryper fra snarene før reven tar dem, og kom deg tilbake til den varme hytta. Isen er glatt!',
    outro: [
      'Hjemturen ble problematisk: girboksen på bilen til Eiliv hadde ikke tålt kulda. Vi fikk skyss til et pensjonat i Gjersvika og så på svensk TV i peisestua.',
      'Til vår overraskelse og begeistring var det et program med ei engelsk rockegruppe, The Searchers. De spilte en låt, «Needles and Pins», som gikk rett til hjertet.',
    ],
    verse: VERSE.vinter,
    req: { rype: 4 },
    reqMsg: '«Vi må ha med flere ryper!»',
    winSay: '«Vi forta oss inn i den varme hytta.»',
    build() {
      const b = new LevelBuilder(150, 12);
      b.begin(7, 9);
      b.ground(0, 14, 9);
      b.decor('snowmobile', 0, 9);
      b.npc(10, 9, 'eiliv', ['«Jeg har med maggot i en boks!»']);
      b.npc(12, 9, 'morten', ['«Stapp aviser ned i buksa, så dere ikke fryser!»']);
      b.narr(5, 'Vinterferien i 1964. Vannene var dekka av is, og det ble sprengkulde.');

      // Frozen Godfisktjønna, with holes for ice fishing.
      b.ground(14, 40, 9, 'I');
      b.water(22, 24, 9);
      b.water(31, 33, 9);
      b.enemy('rev', 27, 9);
      b.ground(40, 150, 9);
      b.flag(41, 9);
      b.narr(44, 'Morten Namsvatn og en til kom forbi på snøskuter. De skulle inspisere rypesnarer og inviterte oss til å bli med.');

      // Up to Sultenfiskåsen.
      b.ground(46, 52, 8);
      b.ground(52, 58, 7);
      b.ground(58, 70, 6);
      b.decor('spruce', 48, 8); b.decor('snare', 55, 7); b.item(56, 6, 'rype');
      b.flag(60, 6);
      b.narr(61, 'Går det an å brenne rå ved, lurte vi på?');
      b.decor('fire', 63, 6);
      b.npc(65, 6, 'morten', ['«Når det er sprengkald vinter er veden nesten helt tørr.»']);
      b.decor('snare', 67, 6); b.item(68, 5, 'rype');
      b.ground(70, 74, 7);
      b.ground(74, 100, 8);
      b.gap(80, 83);
      b.ground(88, 96, 8, 'I');
      b.decor('snare', 75, 8); b.item(76, 7, 'rype');
      b.decor('snare', 85, 8); b.item(86, 7, 'rype');
      b.decor('snare', 96, 8); b.item(97, 7, 'rype');
      b.enemy('rev', 78, 8);
      b.enemy('rev', 92, 8);
      b.decor('spruce', 98, 8);
      b.flag(101, 9);
      b.npc(104, 9, 'far', ['«Jeg tar en omvei aleine, så jeg får meg en ordentlig skitur.»']);
      b.ground(110, 122, 9, 'I');
      b.water(115, 117, 9);
      b.decor('snare', 111, 9); b.item(112, 8, 'rype');
      b.enemy('rev', 120, 9);
      b.decor('spruce', 126, 9); b.decor('rock', 130, 9);
      // Back from his long ski trip round Sultenfiskdalen.
      b.npc(134, 9, 'far', ['«Kald, men fornøyd.»'], { skis: true });
      b.goal('hytte', 137, 9);
      b.decor('spruce', 144, 9);
      return b.done();
    },
  },
];
