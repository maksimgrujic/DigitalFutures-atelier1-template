# Project conventions

## When the user asks for an update
Any change to this sketch gets the full delivery pipeline automatically — do not wait to be asked:

1. Edit the file(s), run `node --check sketch.js` if `sketch.js` changed.
   - Bump `BUILD_TAG` in `sketch.js` **and** the `?v=` query on the `sketch.js`
     `<script>` in `index.html` (same value) — that busts the 10-min Pages cache
     and shows the user which build their phone is running.
2. Commit and push to `main` (repo style: short imperative sentence).
3. Wait for the GitHub Pages deploy to finish and verify it:
   `gh run list --repo maksimgrujic/DigitalFutures-atelier1-template --limit 1 --json status,conclusion`
   then confirm the live `sketch.js` on
   `https://maksimgrujic.github.io/DigitalFutures-atelier1-template/sketch.js` contains the new code.
4. **Always generate and open the QR code** so the user can test on their phone:
   - root cat program → `catqrplaytest2version0.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\catqrplaytest2version0.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/"`
   - `playtest2/` owl program → `owlplaytest2version0.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\owlplaytest2version0.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/playtest2/"`
   - `catv1/` cat v1 → `catqrplaytest2version1.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\catqrplaytest2version1.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/catv1/"`
   - `owlv1/` owl v1 → `owlplaytest2version1.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\owlplaytest2version1.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/owlv1/"`
   - `catworkingprototype/` → `catqrworkingprototype.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\catqrworkingprototype.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/catworkingprototype/"`
   - `owlworkingprototype/` → `owlworkingprototype.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\owlworkingprototype.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/owlworkingprototype/"`
   - `sharkworkingprototype/` → `sharkworkingprototype.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\sharkworkingprototype.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/sharkworkingprototype/"`
   - `lizardworkingprototype/` → `lizardworkingprototype.png`:
     `& "C:\Program Files\nodejs\npx.cmd" --yes qrcode -o "C:\Users\maksi\AppData\Local\Temp\opencode\lizardworkingprototype.png" -w 700 "https://maksimgrujic.github.io/DigitalFutures-atelier1-template/lizardworkingprototype/"`
   followed by `Start-Process` on that PNG. If the write fails with `UNKNOWN: open`,
   a Photos window is holding the old PNG — close that window, then regenerate.
   (Use `npx.cmd`, not `npx` — PowerShell execution policy blocks `npx.ps1`.)
5. Tell the user to reload/close the old tab on the phone (Pages caches ~10 min).

## playtest2 (library owl)
- Lives **entirely** in `playtest2/` (own `index.html`, `sketch.js`, and asset
  copies). Never edit root `sketch.js`/`index.html` for it, or vice versa — the
  two programs must stay independent.
- Same pipeline: `node --check playtest2/sketch.js`, bump `BUILD_TAG` in
  `playtest2/sketch.js` **and** `?v=` in `playtest2/index.html` (same value),
  push, then verify **both**: root still serves its last build tag *and*
  `playtest2/sketch.js` serves the new one.
- Its QR is `owlplaytest2version0.png` → `…/playtest2/` (see step 4).
- Separate persistence: the owl stores direction flips under `owlTiltDir`,
  the cat under `catTiltDir` — they must never share a key.

## Playtest versions (v0, v1, working prototype)
Eight independent programs:

| Program | Folder | URL path | QR file | localStorage key |
|---|---|---|---|---|
| cat v0 | repo root | `/` | `catqrplaytest2version0.png` | `catTiltDir` |
| owl v0 | `playtest2/` | `/playtest2/` | `owlplaytest2version0.png` | `owlTiltDir` |
| cat v1 | `catv1/` | `/catv1/` | `catqrplaytest2version1.png` | `catV1TiltDir` |
| owl v1 | `owlv1/` | `/owlv1/` | `owlplaytest2version1.png` | `owlV1TiltDir` |
| cat working prototype | `catworkingprototype/` | `/catworkingprototype/` | `catqrworkingprototype.png` | none (tilt is gravity-based since `catwp-c`; the old `catWPTiltDir` key is unused) |
| owl working prototype | `owlworkingprototype/` | `/owlworkingprototype/` | `owlworkingprototype.png` | none (shake-only, no tilt to flip) |
| shark working prototype | `sharkworkingprototype/` | `/sharkworkingprototype/` | `sharkworkingprototype.png` | none (tilt directions are auto-detected; flip with `TILT_DIRECTION_X/Y` in code) |
| lizard wizard working prototype | `lizardworkingprototype/` | `/lizardworkingprototype/` | `lizardworkingprototype.png` | none (no tilt since `lizardwp-b`; the old `lizardWPTiltDir` key is unused) |

- **Working prototypes** (added 2026-12-06): cat WP was copied from cat v0, owl WP
  from owl v1, with identical feel. These are the copies to keep developing;
  v0 and v1 stay frozen as playtest references.
- **Cat working prototype tilt** (since `catwp-c`, 2026-12-09): no direction
  arrow, no flip button, no tap-to-recentre. `tiltRoll()` measures how far the
  screen's right edge is raised against real gravity, from the beta/gamma up
  vector projected on the screen's right axis (`screenRight()`, picked by
  `window.orientation` exactly like the shark's `screenAxes()`), so the cat
  always slides downhill (right edge down → right) in either landscape
  direction, held flat, upright or leaning past upright. 0 is true level, so
  there is no calibration; `TILT_DEADZONE` 4° and the old feel constants are
  unchanged. `TILT_DIRECTION` = -1 would reverse it for every phone. A small
  level line in the top-left corner (since `catwp-d`) is the only tilt cue.
- **Shark working prototype** (added 2026-12-08): started as a copy of the owl
  working prototype (SCREEN block kept) with the art swapped: `sharkboy.png`
  (one 48×64 cell, shark crop `{1,32,43,21}`, faces right) and
  `aquariumbackdropsprite.png` (320×180, floor band at y=152 like the other
  rooms). Since build `sharkwp-b` its control is **tilt-to-float, not the
  owl's shake**: tip the phone any way and the shark drifts that way in both
  axes (marble-on-a-tray: right edge down → right, top edge down/away → up),
  water drag (`WATER_DRAG`) makes it floaty, no gravity. TILT block: roll and
  pitch are measured on the screen's own axes from the beta/gamma up vector
  (`screenAxes()` maps by `window.orientation`), so it works held flat or
  upright and in either landscape direction; the first reading and every tap
  set "level". It flips to face its sideways motion, tips its nose with
  vertical speed, bobs gently, and a small wordless tilt gauge sits top-left.
  `SPRITE_SIZE` 0.3. No v0/v1 exists for the shark.
  Since `sharkwp-c` (2026-12-09) the user's new art is in: `sharkboy.png` is
  three 48×64 swim frames (crop `{1,29,43,24}`) that loop nonstop at
  `ANIM_FPS` 8, a new `aquariumbackdropsprite.png` (coral + chest, floor still
  y=152), and `aquariumfilter.png` (320×180 flat teal at ~25% alpha) drawn by
  `drawFilter()` over backdrop, shadow and shark — only the tilt gauge and
  the rotate card sit above it.
- **Lizard wizard working prototype** (added 2026-12-08): started as a copy
  of the cat working prototype (SCREEN block kept) with the art swapped:
  `lizardwizard.png` (three 48×64 cells, crop `{14,9,23,42}`, faces right) and
  `observatoryroombackdrop.png` (320×180, red carpet top at y=152).
  `SPRITE_SIZE` 0.13 (same on-screen pixel size as the cat), dark carpet
  shadow. Its hem stands at `FEET_Y` 156 backdrop px (since `lizardwp-c`;
  the cat-style floor line left it ~2 px above the carpet, which the user
  found too high). `lizardwp-c` also blocks long-press selection/callouts
  (CSS `user-select`/`-webkit-touch-callout: none` in `index.html`, plus
  `blockLongPress()` cancelling `selectstart` and canvas `touchstart`; p5
  still gets the pointer events). Since build `lizardwp-b` there is **no tilt**: it walks back and
  forth along the floor on its own (`WALK_SPEED`, turns at the walls, small
  step bob `WALK_BOB`) and only walks while on frame 1. Touching it (hit box
  padded by `TOUCH_PAD`) runs frame 2 (`OPEN_MS`) → frame 3 (`TALK_MS`, or
  until the finger lifts, whichever is later) → frame 2 (`CLOSE_MS`) → frame 1
  and walking again; a touch during the closing frame 2 goes back to frame 3.
  Timing uses `millis()`; touch uses `mousePressed`/`mouseReleased` with a
  `mouseIsPressed` fallback for lost releases. No v0/v1 exists for the lizard.
- **Default target:** when the user asks for an update without naming a
  version, apply it to **all working prototypes** (`catworkingprototype/`,
  `owlworkingprototype/`, `sharkworkingprototype/`, `lizardworkingprototype/`)
  and regenerate their QRs.
  A change that only fits some characters (e.g. the owl's shake) goes only to
  those. Only touch v0/v1 if the user names them.
- Working prototypes also carry a SCREEN block (wake lock, portrait pause
  card, rotation-lock detection) that v0/v1 do not have.
- Owl working prototype is **shake-only** (since 2026-12-06): shaking climbs,
  gravity floats it down, and moving the phone quickly left/right pushes it
  that way (SIDE SHAKES block: own `devicemotion` listener estimates the
  phone's sideways speed; push = speed past `SIDE_DEADZONE`, curved by
  `SIDE_CURVE`, times `SIDE_GAIN`; sign auto-calibrated against gravity, flip
  with `SIDE_SHAKE_DIRECTION`). Tilt does nothing; its
  direction arrow and flip button were removed and a small climb gauge sits
  top-left instead.

- **v0 is frozen**: when the user asks for a v1 change, never touch the root or
  `playtest2/` files. Each v1 is a full copy (own `index.html`, `sketch.js`,
  assets) of its v0, differing only in the knobs named in its header comment.
- cat v1: `ACCELERATION` 0.20 (v0 0.16) — ~25% faster slide.
  owl v1: `SHAKE_ACCEL` 15 (v0 5) — needs a much harder shake to climb.
- Same pipeline per folder: `node --check <folder>/sketch.js`, bump that
  folder's `BUILD_TAG` and `?v=` together, then verify **all eight** live
  build tags so an edit to one can't silently change another.

## Notes
- `index.html` loads p5.js **2.x** and p5-phone — write p5 2 code: `async setup()` + `await loadImage()`,
  no `preload()`, `mousePressed` (not `touchStarted`).
- p5 2 defaults `angleMode` to **RADIANS** — convert sensor angles with `degrees()`.
- Physics feel constants live in the tuning block at the top of `sketch.js`.
- Local preview: node static server on port 8000 serving the repo root.
