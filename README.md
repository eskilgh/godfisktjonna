# Godfisktjønna

A small pixel-art browser game based on Ingjald's memoir *Barndommens sommerparadis*:
childhood summers at Godfisktjønna in Namdalen in the 1950s, and a winter trip in 1964.

Nine chapters follow the story, with speech bubbles quoting the text and verses from Hans
Gaare's song about Godfisktjønna between chapters.

Play it at https://eskilgh.github.io/godfisktjonna/

Plain HTML and JavaScript, no build step.

## Play locally

```
python tools/serve.py 8765
```

Then open http://127.0.0.1:8765/game/index.html. The server disables caching, so a normal
reload always picks up changes.

Controls: ← → move, Space / ↑ jump (and act), ↓ enter doors, Esc pause, M sound on/off.
On touch devices (held sideways), an NES-style D-pad and an A button appear in the gutters
beside the picture. While playing, the whole left/right edge of the screen works as pad and
button, the A label says what A does right now (HOPP, KAST, SVEIV, NAPP!), and ▼ lights up
at doors. ❚❚ opens a pause menu with sound, fullscreen and back-to-title. Using a keyboard
hides the touch controls again; `?touch` forces them on.
On phones the first tap goes fullscreen where the browser allows it (Android). Added to the
home screen (`game/manifest.webmanifest`), the game opens fullscreen in landscape with no
browser bars, which is the only way on iPhone; the title screen there says how.

All chapters, maps and special spots are linked from `game/debug/`. Handy URLs while developing: `?level=N&play` (jump into chapter N), `?map=N` (chapter map),
`&char=syttitall|bestefar` (pick Ingjald), `&crawl` (scrolling-text interludes, draft),
`game/sound-test.html` (all sounds), `game/sprite-lab.html` (sprites).

## High scores

A new game asks for your name (prefilled with the last one; «Hopp over» plays without saving).
Each chapter ends with a score screen and a top list; a full run from the title screen also
lands on a whole-game list. 🏆 on the title screen (T on a keyboard) shows all lists. While
playing, the HUD shows the running score: 100 per item the chapter needs, 150 per extra one
(fish by weight), minus 100 per lost heart (at most 500). Winning the chapter adds 1000 and up
to 1000 for speed against its par time (`PAR` in `game/scores.js`).

Scores are shared through Firestore in the Firebase project `godfisktjonna`
(`game/scores-config.js`, no API key needed). `firestore.rules` lets anyone read the lists and add a valid score,
but not change or delete one. Remove unwanted entries in the
[Firebase console](https://console.firebase.google.com/project/godfisktjonna/firestore/databases/-default-/data).
Deploy rule changes with `npx firebase-tools deploy --only firestore:rules`. URLs with debug
parameters (`?level=` etc.) never save; without a config, lists stay on the device.

## Layout

- `game/` – the game. `index.html` lists the scripts in load order; `game.js` is the engine,
  `levels.js` the chapter data, and the special chapters live in their own files
  (`topdown.js` Frogger crossing, `fishing.js`, `donkraft.js`, `hoppere.js`, `maze.js`,
  `rokjikjin.js`, `vinter.js`). `map.js` draws the chapter maps from `mapdata.js`.
- `game/music/` – the 8-bit tracks used in the game. Optional real bird recordings can be
  dropped in as `storlom.mp3`, `fjellvak.mp3` and `rype.mp3`.
- `tools/` – `serve.py` (dev server) and `bake_map.py` (bakes `game/mapdata.js` from
  OpenStreetMap data).
- `tests/` – Node scripts that load the game with a stubbed DOM and play it with bots, e.g.
  `node tests/t-flow.js`, `node tests/solve.js 7 60`, `node tests/solve-frog.js`.
- `originals/` – private family photos, the full memoir text and the original recording;
  not in the repository.
- `.github/workflows/pages.yml` – publishes `index.html` and `game/` to GitHub Pages on
  every push to `main`.

## Credits

- Story: Ingjald. Song «Go'fesktjønna»: Hans Gaare.
- Map data © OpenStreetMap contributors (ODbL). Place names: Kartverket.
