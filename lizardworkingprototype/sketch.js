// ======================================================================
//  TUNE THE FEEL HERE  —  observatory lizard wizard, WORKING PROTOTYPE
//  (lizardworkingprototype/)
//  No tilt: the lizard strolls back and forth along the floor on its own,
//  turning at the walls. Touch it and it opens its mouth (frame 2), talks
//  (frame 3) and closes it again (frame 2) before walking on (frame 1). Keep
//  your finger on it and frame 3 holds until you let go. It only walks while
//  it is on frame 1 — any other frame and it stands still.
//  Started 2026-12-08 as a copy of the cat working prototype with the art
//  swapped (lizardwizard.png, observatoryroombackdrop.png); the cat's tilt
//  slide, direction arrow, flip button and tilt gauge were then replaced
//  with this walk + touch. Edit this folder freely; the cat working
//  prototype is a separate program.
// ======================================================================
const WALK_SPEED = 0.0015;       // stroll speed, as a fraction of the room's width per
                                 //       frame (0.0015 = crosses the room in ~11 s)
const WALK_BOB = 0.02;           // little up-and-down step while walking, as a fraction
                                 //       of its height (0 = glides without bobbing)
const WALK_STEP_RATE = 0.14;     // how fast those steps come
const OPEN_MS = 120;             // touch: frame 2 shows this long on the way in...
const TALK_MS = 700;             // ...then frame 3 this long (or until the finger lifts,
                                 //       whichever is later)...
const CLOSE_MS = 120;            // ...then frame 2 this long on the way out, then walk
const TOUCH_PAD = 0.3;           // extra touch area around the lizard, as a fraction
                                 //       of its width, so it is easy to hit
const SPRITE_SIZE = 0.13;        // lizard width as a fraction of the smaller stage side
                                 //       (0.13 draws its pixels the same size as the cat's)
const STAGE_ASPECT = 16 / 9;     // the play area is always this shape (landscape)
const FEET_Y = 156;              // where the robe's hem stands, in backdrop pixels down
                                 //       from the top (the carpet's top edge is 152, the
                                 //       furniture stands at ~156-158). Bigger = lower.
                                 //       Was ~150, which left it floating just above.
const BUILD_TAG = '2026-12-08-lizardwp-c'; // not drawn on screen, but bumped on every
                                  // deploy so the repo always says which build is live
                                  // (matches index.html ?v=)
// ======================================================================

const SHEET_SPRITE = 'lizardwizard.png';
// The sheet is one strip of three equal 48x64 cells, and every frame's artwork
// sits at the same offset inside its cell (x 14..36, y 9..50, facing right) —
// so one crop rect pulls out all three, with the robe's hem on the bottom edge.
const SHEET_CELL_W = 48;
const SHEET_FRAME = { x: 14, y: 9, w: 23, h: 42 };
const BACKDROP_SPRITE = 'observatoryroombackdrop.png';

let backdrop = null;

let frames = [];     // [frame 1 mouth shut, frame 2 mouth open, frame 3 talking]
let lizard = null;

// What the lizard is doing: 'walk' (frame 1), 'open' (frame 2), 'talk'
// (frame 3) or 'close' (frame 2), and when that started (ms).
let phase = 'walk';
let phaseSince = 0;
let touchHeld = false; // a finger that started on the lizard is still down

let gotData = false; // true once motion sensor readings start arriving (used
                     // only to spot a rotation lock — tilt moves nothing)
let rxDeg = 0;
let ryDeg = 0;

// ----------------------------------------------------------------------
//  SCREEN: keep it awake, insist on landscape, and spot a rotation lock
// ----------------------------------------------------------------------
// Screen Wake Lock stops the phone dimming or sleeping mid-play. Browsers drop
// the lock whenever the tab is hidden, so it is asked for again on return, on
// the consent tap and on every tap (some browsers only grant it after one).
let wakeLock = null;
let wakeLockPending = false;

async function keepScreenOn() {
  if (wakeLock || wakeLockPending || !('wakeLock' in navigator)) return;
  if (document.visibilityState !== 'visible') return;
  wakeLockPending = true;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (e) {
    wakeLock = null;
  }
  wakeLockPending = false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') keepScreenOn();
});

// Which way gravity points in the phone's own frame (unit vector, smoothed),
// worked out from p5's rotationX/Y (beta/gamma):
//   upX = along the short edge: near +/-1 when the phone is held sideways
//   upY = along the long edge:  near +/-1 when it is held upright
let upX = 0;
let upY = 0;

function trackPhoneUp() {
  if (!gotData) return;
  const b = rxDeg * Math.PI / 180;
  const g = ryDeg * Math.PI / 180;
  upX = lerp(upX, -Math.cos(b) * Math.sin(g), 0.15);
  upY = lerp(upY, Math.sin(b), 0.15);
}

function isPortrait() {
  return height > width;
}

// The page is portrait but the phone is physically on its side: the OS
// rotation lock is stopping the page from turning. A web page can't override
// that on iPhone, so the player is asked to switch the lock off.
function rotationLocked() {
  return gotData && abs(upX) > 0.5 && abs(upX) > 2 * abs(upY);
}

// Pause card shown while the page is portrait, styled like the consent prompt.
// With the rotation lock on, the card turns to face the player (who is already
// holding the phone sideways) and asks them to switch the lock off.
function drawRotatePrompt() {
  noStroke();
  fill(0, 0, 0, 55);
  rect(0, 0, width, height);

  const locked = rotationLocked();
  const across = locked ? height : width; // the player's left-right span
  const cardW = min(across * 0.86, 380);
  const cardH = cardW * 0.62;

  push();
  translate(width / 2, height / 2);
  if (locked) rotate(upX > 0 ? HALF_PI : -HALF_PI);

  fill(0, 0, 12, 88);
  rect(-cardW / 2, -cardH / 2, cardW, cardH, 14);

  const icon = cardH * 0.42;
  if (locked) drawLockIcon(0, -cardH * 0.12, icon);
  else drawPhoneIcon(0, -cardH * 0.12, icon);

  noStroke();
  fill(0, 0, 95);
  textAlign(CENTER, CENTER);
  textSize(cardH * 0.13);
  text(locked ? 'Turn off rotation lock' : 'Turn your phone sideways', 0, cardH * 0.3);
  pop();
}

// A phone outline that keeps turning from upright to sideways.
function drawPhoneIcon(x, y, size) {
  const t = (frameCount % 150) / 150;
  const k = constrain((t - 0.25) / 0.3, 0, 1);
  push();
  translate(x, y);
  rotate(-HALF_PI * k * k * (3 - 2 * k));
  noFill();
  stroke(0, 0, 95);
  strokeWeight(max(2, size * 0.07));
  rect(-size * 0.28, -size * 0.5, size * 0.56, size, size * 0.1);
  line(-size * 0.08, size * 0.38, size * 0.08, size * 0.38);
  pop();
}

// A padlock inside a circular arrow: the usual rotation-lock symbol.
function drawLockIcon(x, y, size) {
  const r = size * 0.5;
  const a0 = -HALF_PI + 0.6;
  const a1 = -HALF_PI + TWO_PI - 0.6;
  push();
  translate(x, y);
  noFill();
  stroke(0, 0, 95);
  strokeWeight(max(2, size * 0.07));
  arc(0, 0, r * 2, r * 2, a0, a1, OPEN);
  arc(0, -size * 0.06, size * 0.3, size * 0.34, PI, TWO_PI, OPEN); // shackle

  noStroke();
  fill(0, 0, 95);
  const ex = Math.cos(a1) * r;
  const ey = Math.sin(a1) * r;
  const tx = -Math.sin(a1);
  const ty = Math.cos(a1);
  const h = size * 0.16;
  triangle(ex + tx * h, ey + ty * h,
           ex + Math.cos(a1) * h * 0.6, ey + Math.sin(a1) * h * 0.6,
           ex - Math.cos(a1) * h * 0.6, ey - Math.sin(a1) * h * 0.6);
  rect(-size * 0.2, -size * 0.06, size * 0.4, size * 0.3, size * 0.05); // body
  pop();
}

async function setup() {
  lockLandscape();
  keepScreenOn();
  createCanvas(windowWidth, windowHeight);
  blockLongPress();
  colorMode(HSB, 360, 100, 100, 100);
  noSmooth();
  lockGestures();
  // Consent overlay: shows the sensor request once, disappears on tap. The
  // sensors only feed the rotation-lock check now.
  enableSensorTap('Tap to enable motion sensors');
  if (window.isDesktop) showDesktopQr({ label: '' });

  const sheet = await loadSprite(SHEET_SPRITE);
  frames = [sheetFrame(sheet, 0), sheetFrame(sheet, 1), sheetFrame(sheet, 2)];
  backdrop = await loadSprite(BACKDROP_SPRITE);
  makeLizard();
}

// Holding a finger down must not turn into "select text / copy" (iPhone) or a
// long-press menu. index.html switches selection and callouts off in CSS; this
// also cancels the touch's default action on the canvas itself. p5 reads
// pointer events, which still arrive, so touching the lizard keeps working.
// The consent overlay is its own element, so its tap is untouched.
function blockLongPress() {
  document.addEventListener('selectstart', (e) => e.preventDefault());
  const el = document.querySelector('canvas');
  if (el) el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
}

// Landscape lock. orientation.lock() only sticks while fullscreen, and Chrome
// only allows fullscreen from a user gesture — so we try on load, and again
// after the permission tap and on any tap made while still in portrait.
async function lockLandscape() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) {}
}

async function loadSprite(name) {
  try {
    return await loadImage(encodeURI(name));
  } catch (e) {
    return null;
  }
}

// Slice frame i (0-based) out of the sprite sheet as its own image.
function sheetFrame(sheet, i) {
  if (!sheet) return null;
  const f = SHEET_FRAME;
  return sheet.get(f.x + i * SHEET_CELL_W, f.y, f.w, f.h);
}

function stageRect() {
  let w = width;
  let h = width / STAGE_ASPECT;
  if (h > height) {
    h = height;
    w = height * STAGE_ASPECT;
  }
  return { x: (width - w) / 2, y: (height - h) / 2, w: w, h: h };
}

// The line the lizard stands on, in canvas px (FEET_Y measured on the 180px-tall
// backdrop, so it lands on the same spot of the carpet on every screen). The
// lizard's feet and its shadow both go through here so they can never drift apart.
function floorY(s) {
  return s.y + s.h * (FEET_Y / 180);
}

function makeLizard() {
  const s = stageRect();
  const size = min(s.w, s.h) * SPRITE_SIZE;
  lizard = {
    x: s.x + s.w / 2,  // starts mid-room, walking right
    y: 0,
    w: size,
    h: size * (SHEET_FRAME.h / SHEET_FRAME.w),
    dir: 1,            // 1 = walking/facing right (as drawn), -1 = left
    step: 0            // walk-cycle counter for the step bob
  };
  placeOnFloor(s);
}

function placeOnFloor(s) {
  lizard.y = floorY(s) - lizard.h / 2;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  const s = stageRect();
  lizard.w = min(s.w, s.h) * SPRITE_SIZE;
  lizard.h = lizard.w * (SHEET_FRAME.h / SHEET_FRAME.w);
  lizard.x = constrain(lizard.x, s.x + lizard.w / 2, s.x + s.w - lizard.w / 2);
  placeOnFloor(s);
}

function userSetupComplete() {
  gotData = false;
  lockLandscape();
  keepScreenOn();
}

function draw() {
  background(232, 15, 8);

  const s = stageRect();
  noStroke();
  fill(222, 66, 25); // observatory navy, shown only if the backdrop fails to load
  rect(s.x, s.y, s.w, s.h);
  if (backdrop) image(backdrop, s.x, s.y, s.w, s.h);

  rxDeg = degrees(rotationX);
  ryDeg = degrees(rotationY);
  trackSensorData();
  trackPhoneUp();

  // Portrait: freeze the room and ask for landscape (or for the rotation
  // lock to be switched off) until the page turns sideways.
  if (isPortrait()) {
    drawLizard();
    drawRotatePrompt();
    return;
  }

  updatePhase();
  if (phase === 'walk') walk(s);

  drawLizard();
}

function trackSensorData() {
  if (!window.sensorsEnabled || gotData) return;
  if (abs(rxDeg) > 0.5 || abs(ryDeg) > 0.5 || abs(degrees(rotationZ)) > 0.5) {
    gotData = true;
  }
}

// Frame 1 only: stroll along the floor and turn around at each wall.
function walk(s) {
  lizard.x += lizard.dir * WALK_SPEED * s.w;
  lizard.step += WALK_STEP_RATE;
  const left = s.x + lizard.w / 2;
  const right = s.x + s.w - lizard.w / 2;
  if (lizard.x >= right) {
    lizard.x = right;
    lizard.dir = -1;
  } else if (lizard.x <= left) {
    lizard.x = left;
    lizard.dir = 1;
  }
}

// ----------------------------------------------------------------------
//  TOUCH: frame 2 -> frame 3 (held while the finger stays down) -> frame 2 -> walk
// ----------------------------------------------------------------------
function setPhase(p) {
  phase = p;
  phaseSince = millis();
}

// A finger landed on the lizard.
function pokeLizard() {
  touchHeld = true;
  if (phase === 'walk') setPhase('open');       // start the sequence
  else if (phase === 'close') setPhase('talk'); // caught on the way out: talk again
  else if (phase === 'talk') phaseSince = millis(); // keep talking a full beat
}

function updatePhase() {
  if (touchHeld && !mouseIsPressed) touchHeld = false; // a lift we never heard about
  const t = millis() - phaseSince;
  if (phase === 'open' && t >= OPEN_MS) setPhase('talk');
  else if (phase === 'talk' && t >= TALK_MS && !touchHeld) setPhase('close');
  else if (phase === 'close' && t >= CLOSE_MS) setPhase('walk');
}

function currentFrame() {
  if (phase === 'talk') return frames[2];
  if (phase === 'open' || phase === 'close') return frames[1];
  return frames[0];
}

// Generous hit box around the sprite, so a small lizard is still easy to touch.
function touchingLizard(x, y) {
  const pad = lizard.w * TOUCH_PAD;
  return abs(x - lizard.x) <= lizard.w / 2 + pad && abs(y - lizard.y) <= lizard.h / 2 + pad;
}

function drawLizard() {
  const bob = phase === 'walk' ? -abs(Math.sin(lizard.step)) * lizard.h * WALK_BOB : 0;
  push();
  translate(lizard.x, lizard.y);

  noStroke();
  fill(0, 60, 15, 45); // dark tint on the red carpet
  ellipse(0, lizard.h * 0.5, lizard.w * 0.85, lizard.h * 0.2);

  translate(0, bob);
  const img = currentFrame();
  if (img) {
    scale(lizard.dir, 1); // art faces right; flip when walking left
    image(img, -lizard.w / 2, -lizard.h / 2, lizard.w, lizard.h);
  } else {
    fill(0, 0, 15);
    ellipse(0, 0, lizard.w * 0.8, lizard.h * 0.8);
  }
  pop();
}

function mousePressed() {
  keepScreenOn();
  if (isPortrait()) {
    lockLandscape(); // Android: fullscreen + orientation lock need a tap
    return false;
  }
  if (lizard && touchingLizard(mouseX, mouseY)) pokeLizard();
  return false;
}

function mouseReleased() {
  touchHeld = false;
  return false;
}
