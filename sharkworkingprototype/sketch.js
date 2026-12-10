// ======================================================================
//  TUNE THE FEEL HERE  —  aquarium shark, WORKING PROTOTYPE (sharkworkingprototype/)
//  Tilt to float: tip the phone any way and the shark drifts that way through
//  the water, like a marble on a tray but slow and floaty — tip the right edge
//  down and it swims right, tip the top edge down (away from you) and it swims
//  up. Level the phone again and it glides to a hover. Up/down and left/right
//  both work, so it can go anywhere in the tank. Tap to make the current way
//  you are holding the phone count as level.
//  Started 2026-12-08 as a copy of the owl working prototype with the art
//  swapped (sharkboy.png, aquariumbackdropsprite.png); the owl's shake controls
//  were then replaced with this tilt control. 2026-12-09: new 3-frame swimming
//  shark (loops nonstop) and new aquarium backdrop, with aquariumfilter.png
//  laid over the whole scene as a water tint. Edit this folder freely; the owl
//  working prototype is a separate program.
// ======================================================================
const TILT_SENSITIVITY = 1 / 26; // how hard each degree of tilt pushes (bigger = snappier)
const TILT_DEADZONE = 4;         // degrees of tilt ignored, so it hovers when you hold still
const MAX_FORCE = 1.6;           // cap on the push, reached at ~45° of tilt
const ACCELERATION = 0.2;        // how fast push becomes speed (bigger = more instant)
const WATER_DRAG = 0.96;         // 0.9 = thick water, stops fast; 0.99 = glides on and on
const MAX_SPEED = 5;             // top swimming speed (px/frame)
const STOP_SPEED = 0.02;         // below this speed the shark comes to a full stop
const TILT_DIRECTION_X = 1;      // set to -1 if tipping the right edge down sends it left
const TILT_DIRECTION_Y = 1;      // set to -1 if tipping the top edge away sends it down
const KEY_PUSH = 1;              // desktop: how hard the arrow keys push
const SPRITE_SIZE = 0.3;         // shark width as a fraction of the smaller stage side
                                 //       (was 0.19 — about 1.6x bigger now)
const SPRITE_PITCH = 0.08;       // how much the nose tips up/down while swimming up/down
const BOB_AMOUNT = 0.05;         // idle float bob, as a fraction of the shark's height
const BOB_SPEED = 0.05;          // how fast it bobs
const WALL_BOUNCE = 0;           // 0 = rests against the tank walls, 0.5 = soft bounce
const STAGE_ASPECT = 16 / 9;     // the play area is always this shape (landscape)
const FLOOR_FRACTION = 0.865;    // floor line as a fraction of stage height — the shark
                                 // can't swim below the dark floor band's top edge
const ANIM_FPS = 8;              // swim loop speed — all 3 frames cycle nonstop, moving or not
const TURN_SPEED = 0.3;          // sideways speed (px/frame) past which the shark turns
                                 //       to face the way it is moving
const BUILD_TAG = '2026-12-09-sharkwp-c'; // bumped on every deploy (matches index.html ?v=)
// ======================================================================

const SHEET_SPRITE = 'sharkboy.png';
// One strip of three 48x64 swim frames, every one inside the same crop box in
// its cell (x 1..43, y 29..52 — frame 1's lower fin reaches the bottom row),
// facing right. Every cell on the sheet is picked up and looped.
const SHEET_CELL_W = 48;
const SHEET_FRAME = { x: 1, y: 29, w: 43, h: 24 };
const BACKDROP_SPRITE = 'aquariumbackdropsprite.png';
// Full-room water tint (320x180, see-through teal), drawn over the backdrop,
// the shadow and the shark; only the tilt gauge and the rotate card sit above it.
const FILTER_SPRITE = 'aquariumfilter.png';

let backdrop = null;
let filterImg = null;
let frames = [];
let shark = null;

let gotData = false; // true once motion sensor readings start arriving
let rxDeg = 0;
let ryDeg = 0;
let baseRoll = null;  // the "level" pose, set on the first reading and on every tap
let basePitch = null;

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

// Which way is up in the phone's own frame (unit vector, smoothed), worked
// out from p5's rotationX/Y (beta/gamma):
//   upX = along the short edge: near +/-1 when the phone is held sideways
//   upY = along the long edge:  near +/-1 when it is held upright
//   upZ = out of the screen:    near +1 when it lies flat, screen up
// The shark's tilt control reads all three; the rotation-lock check uses X/Y.
let upX = 0;
let upY = 0;
let upZ = 1;
let upFresh = true; // the first reading is taken as-is instead of eased in

function trackPhoneUp() {
  if (!gotData) {
    upFresh = true;
    return;
  }
  const b = rxDeg * Math.PI / 180;
  const g = ryDeg * Math.PI / 180;
  const x = -Math.cos(b) * Math.sin(g);
  const y = Math.sin(b);
  const z = Math.cos(b) * Math.cos(g);
  const k = upFresh ? 1 : 0.15;
  upFresh = false;
  upX = lerp(upX, x, k);
  upY = lerp(upY, y, k);
  upZ = lerp(upZ, z, k);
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

// ----------------------------------------------------------------------
//  TILT: which way the phone is tipped, measured along the SCREEN's axes
// ----------------------------------------------------------------------
// Two angles, both worked out from the up vector above so they hold up however
// the phone is held (flat like a tray, upright like a picture, or in between)
// and whichever way it was turned into landscape:
//   roll  = how far the screen's right edge is raised (-90..90°)
//   pitch = how far the screen is tipped back about its left-right line
//           (0° = lying flat, 90° = upright facing you)
// The shark moves by how far each angle has changed from the "level" pose.

// The screen's right and up directions in the phone's own frame. Which phone
// axis that is depends on which way the phone was turned into landscape.
function screenAxes() {
  let angle = typeof window.orientation === 'number' ? window.orientation
            : (screen.orientation ? screen.orientation.angle : 0);
  angle = ((angle % 360) + 360) % 360;
  if (angle === 90) return { r: [0, -1, 0], u: [1, 0, 0] };  // turned anticlockwise
  if (angle === 270) return { r: [0, 1, 0], u: [-1, 0, 0] }; // turned clockwise
  if (angle === 180) return { r: [-1, 0, 0], u: [0, -1, 0] };
  return { r: [1, 0, 0], u: [0, 1, 0] };
}

function tiltAngles() {
  const a = screenAxes();
  const ur = upX * a.r[0] + upY * a.r[1] + upZ * a.r[2];
  const uu = upX * a.u[0] + upY * a.u[1] + upZ * a.u[2];
  const len = Math.hypot(upX, upY, upZ) || 1;
  return {
    roll: degrees(Math.asin(constrain(ur / len, -1, 1))),
    pitch: degrees(Math.atan2(uu, upZ))
  };
}

// Take the current pose as level.
function setLevel() {
  const t = tiltAngles();
  baseRoll = t.roll;
  basePitch = t.pitch;
}

// Degrees past the deadzone, keeping the sign (no jump at the deadzone edge).
function pastDeadzone(d) {
  return Math.sign(d) * max(0, abs(d) - TILT_DEADZONE);
}

// The push on the shark this frame, in screen directions (+x right, +y down).
function readInput() {
  let x = 0;
  let y = 0;

  if (gotData && baseRoll !== null) {
    const t = tiltAngles();
    const dRoll = t.roll - baseRoll;                // + = right edge raised
    const dPitch = normDeg(t.pitch - basePitch);    // - = top edge tipped down/away
    x = -pastDeadzone(dRoll) * TILT_SENSITIVITY * TILT_DIRECTION_X;  // right edge down -> right
    y = pastDeadzone(dPitch) * TILT_SENSITIVITY * TILT_DIRECTION_Y;  // top edge down -> up
  }

  if (keyIsDown(LEFT_ARROW)) x -= KEY_PUSH;  // desktop stand-ins for tilting
  if (keyIsDown(RIGHT_ARROW)) x += KEY_PUSH;
  if (keyIsDown(UP_ARROW)) y -= KEY_PUSH;
  if (keyIsDown(DOWN_ARROW)) y += KEY_PUSH;

  return { x: constrain(x, -MAX_FORCE, MAX_FORCE), y: constrain(y, -MAX_FORCE, MAX_FORCE) };
}

function normDeg(d) {
  return ((d + 180) % 360 + 360) % 360 - 180;
}

async function setup() {
  lockLandscape();
  keepScreenOn();
  createCanvas(windowWidth, windowHeight);
  colorMode(HSB, 360, 100, 100, 100);
  noSmooth();
  lockGestures();
  // Consent overlay: shows the sensor request once, disappears on tap.
  enableSensorTap('Tap to enable motion sensors');
  if (window.isDesktop) showDesktopQr({ label: '' });

  const sheet = await loadSprite(SHEET_SPRITE);
  const cells = sheet ? max(1, floor(sheet.width / SHEET_CELL_W)) : 0;
  frames = [];
  for (let i = 0; i < cells; i++) frames.push(sheetFrame(sheet, i));
  backdrop = await loadSprite(BACKDROP_SPRITE);
  filterImg = await loadSprite(FILTER_SPRITE);
  makeShark();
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

// The floor line, in canvas px: the top edge of the dark floor band drawn in
// the backdrop. The shark stays above it and its shadow is drawn on it — one
// helper so clamp and shadow can never drift apart.
function floorY(s) {
  return s.y + s.h * FLOOR_FRACTION;
}

function makeShark() {
  const s = stageRect();
  const size = min(s.w, s.h) * SPRITE_SIZE;
  const aspect = SHEET_FRAME.h / SHEET_FRAME.w; // 24 / 43 — long and flat
  shark = {
    x: s.x + s.w / 2,    // start in the middle of the tank
    y: s.y + s.h * 0.45,
    vx: 0,
    vy: 0,
    facing: 1,           // 1 = facing right (as drawn), -1 = flipped to face left
    w: size,
    h: size * aspect
  };
}

// Turning the phone swaps the screen's axes, so the level pose is taken again.
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  const s = stageRect();
  shark.w = min(s.w, s.h) * SPRITE_SIZE;
  shark.h = shark.w * (SHEET_FRAME.h / SHEET_FRAME.w);
  shark.x = constrain(shark.x, s.x + shark.w / 2, s.x + s.w - shark.w / 2);
  shark.y = constrain(shark.y, s.y + shark.h / 2, floorY(s) - shark.h / 2);
  if (gotData) setLevel();
}

function userSetupComplete() {
  gotData = false;
  upFresh = true;
  baseRoll = null;
  basePitch = null;
  lockLandscape();
  keepScreenOn();
}

function draw() {
  background(232, 15, 8);

  const s = stageRect();
  noStroke();
  fill(190, 81, 47); // aquarium teal, shown only if the backdrop fails to load
  rect(s.x, s.y, s.w, s.h);
  if (backdrop) image(backdrop, s.x, s.y, s.w, s.h);

  rxDeg = degrees(rotationX);
  ryDeg = degrees(rotationY);
  trackSensorData();
  trackPhoneUp();
  if (gotData && baseRoll === null) setLevel(); // first reading = level

  // Portrait: freeze the tank and ask for landscape (or for the rotation
  // lock to be switched off) until the page turns sideways.
  if (isPortrait()) {
    shark.vx = 0;
    shark.vy = 0;
    drawShadow(s);
    drawShark();
    drawFilter(s);
    drawRotatePrompt();
    return;
  }

  // Tilt pushes, the water slows it: speed settles where the two balance, so a
  // small tip is a slow drift and a big tip a quick swim.
  const t = readInput();
  shark.vx = (shark.vx + t.x * ACCELERATION) * WATER_DRAG;
  shark.vy = (shark.vy + t.y * ACCELERATION) * WATER_DRAG;
  const speed = Math.hypot(shark.vx, shark.vy);
  if (speed > MAX_SPEED) {
    shark.vx *= MAX_SPEED / speed;
    shark.vy *= MAX_SPEED / speed;
  }
  if (abs(shark.vx) < STOP_SPEED) shark.vx = 0;
  if (abs(shark.vy) < STOP_SPEED) shark.vy = 0;
  shark.x += shark.vx;
  shark.y += shark.vy;
  stopAtBounds(s);

  // Turn to face the way it is swimming; keep the last facing while it hovers.
  if (abs(shark.vx) > TURN_SPEED) shark.facing = Math.sign(shark.vx);

  drawShadow(s);
  drawShark();
  drawFilter(s);
  drawTiltGauge(s, t);
}

// The water tint over the whole room, same size and place as the backdrop.
function drawFilter(s) {
  if (filterImg) image(filterImg, s.x, s.y, s.w, s.h);
}

function trackSensorData() {
  if (!window.sensorsEnabled || gotData) return;
  if (abs(rxDeg) > 0.5 || abs(ryDeg) > 0.5 || abs(degrees(rotationZ)) > 0.5) {
    gotData = true;
  }
}

// The tank walls, the surface and the floor line stop the shark.
function stopAtBounds(s) {
  const hw = shark.w / 2;
  const hh = shark.h / 2;
  if (shark.x < s.x + hw) {
    shark.x = s.x + hw;
    shark.vx = -shark.vx * WALL_BOUNCE;
  } else if (shark.x > s.x + s.w - hw) {
    shark.x = s.x + s.w - hw;
    shark.vx = -shark.vx * WALL_BOUNCE;
  }
  if (shark.y < s.y + hh) {
    shark.y = s.y + hh;
    shark.vy = -shark.vy * WALL_BOUNCE;
  } else if (shark.y > floorY(s) - hh) {
    shark.y = floorY(s) - hh;
    shark.vy = -shark.vy * WALL_BOUNCE;
  }
}

// Wordless tilt gauge (top-left): the dot slides inside the ring the way the
// tilt is pushing the shark, and sits in the middle when the phone is level.
function drawTiltGauge(s, t) {
  const cx = s.x + 30;
  const cy = s.y + 30;
  const r = 18;

  noFill();
  stroke(0, 0, 88, 60);
  strokeWeight(1);
  circle(cx, cy, r * 2);
  line(cx - 4, cy, cx + 4, cy);
  line(cx, cy - 4, cx, cy + 4);

  noStroke();
  fill(0, 0, 95, 85);
  circle(cx + (t.x / MAX_FORCE) * (r - 4), cy + (t.y / MAX_FORCE) * (r - 4), 8);
}

// The shark's shadow on the floor: shrinks and fades the higher it swims, so
// depth reads at a glance without any text.
function drawShadow(s) {
  const span = floorY(s) - s.y;
  const alt = span > 0 ? constrain((floorY(s) - shark.y) / span, 0, 1) : 0;
  const k = 1 - alt * 0.55;
  noStroke();
  fill(195, 70, 10, 40 * k); // dark tint on the teal floor
  ellipse(shark.x, floorY(s), shark.w * 0.85 * k, shark.w * 0.12 * k);
}

// The swim frames loop constantly, whether the shark is moving or hovering.
function currentFrame() {
  if (!frames.length) return null;
  return frames[floor(frameCount / (60 / ANIM_FPS)) % frames.length];
}

function drawShark() {
  const bob = Math.sin(frameCount * BOB_SPEED) * shark.h * BOB_AMOUNT; // idle float
  push();
  translate(shark.x, shark.y + bob);
  rotate(constrain(shark.vy * SPRITE_PITCH * shark.facing, -0.35, 0.35)); // nose up when rising
  scale(shark.facing, 1);                                                 // art faces right; flip for left
  const img = currentFrame();
  if (img) {
    image(img, -shark.w / 2, -shark.h / 2, shark.w, shark.h);
  } else {
    noStroke();
    fill(0, 0, 15);
    ellipse(0, 0, shark.w * 0.8, shark.h * 0.8);
  }
  pop();
}

// A tap makes the way the phone is held right now count as level (and keeps
// the screen awake / pushes for landscape on Android).
function mousePressed() {
  keepScreenOn();
  if (isPortrait()) {
    lockLandscape(); // Android: fullscreen + orientation lock need a tap
    return false;
  }
  if (window.sensorsEnabled && gotData) setLevel();
  return false;
}
