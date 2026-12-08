// ======================================================================
//  TUNE THE FEEL HERE  —  aquarium shark, WORKING PROTOTYPE (sharkworkingprototype/)
//  Shake-only: shake the phone to swim up; stop shaking and it sinks gently back
//  down to the floor. Moving the phone quickly left or right pushes the shark
//  that way (harder = further), then it glides to a stop. Tilt does nothing.
//  Copied from the owl working prototype (owlworkingprototype/, build owlwp-f)
//  on 2026-12-08 with the same feel; only the art changed: sharkboy.png and
//  aquariumbackdropsprite.png replace the owl and library, the shark turns to
//  face the way it moves, and its floor shadow is a dark tint for the water.
//  Edit this folder freely; the owl working prototype is a separate program.
// ======================================================================
const SHAKE_ACCEL = 15;          // same as the owl working prototype — a firm shake.
                                 //       In p5 units (p5 reports acceleration x2), so
                                 //       15 = ~7.5 m/s² of real shake.
                                 //       Also feeds setShakeThreshold() for deviceShaken().
const SHAKE_HOLD = 10;           // frames of lift kept alive after each shake pulse, so a
                                 //       shake's back-and-forth reads as steady climbing
const LIFT = 0.35;               // upward push per frame while shaking
const MAX_CLIMB = 3;             // terminal climb speed (px/frame)
const GRAVITY = 0.06;            // gentle pull down once the shaking stops
const MAX_FALL = 1.3;            // terminal descent speed — a slow, floaty fall
// Side shakes: the shark is pushed the way the PHONE is moving, harder the faster
// it moves. Quick strokes count, slow ones don't — so flick or shake toward a
// side and the shark goes there; an even back-and-forth shake just sways it.
const SIDE_GAIN = 2.5;           // the main "how strong" knob: a firm 10 cm flick moves
                                 //       the shark ~90 px, four quick shakes toward a side
                                 //       carry it ~half the room
const SIDE_CURVE = 2;            // push grows with speed^this: 2 makes fast strokes count
                                 //       far more than slow returns, so direction is clear
                                 //       (1 = straight proportional, softer)
const SIDE_DEADZONE = 0.15;      // phone speed (m/s) ignored: hand drift and slow
                                 //       moves don't count
const SIDE_MEMORY = 0.4;         // seconds the phone-speed estimate takes to fade, so
                                 //       sensor drift can't build up into a push
const MAX_SIDE_SPEED = 6;        // cap on the shark's sideways speed (px/frame)
const SIDE_FRICTION = 0.95;      // sideways glide: lower = stops sooner
const SIDE_SHAKE_DIRECTION = 1;  // set to -1 if moving the phone left sends the shark right
const SPRITE_LEAN = 0.05;        // how much the shark banks while drifting sideways
const WALL_BOUNCE = 0;           // 0 = rests against walls/ceiling/floor, 0.5 = soft bounce
const SPRITE_SIZE = 0.19;        // shark width as a fraction of the smaller stage side
                                 //       (0.19 draws its pixels the same size as the owl's)
const STAGE_ASPECT = 16 / 9;     // the play area is always this shape (landscape)
const FLOOR_FRACTION = 0.865;    // floor line as a fraction of stage height — the shark
                                 // settles on the dark floor band's top edge and rests there
const ANIM_FPS = 8;              // frame loop speed, if the sheet ever gets more frames
const TURN_SPEED = 0.3;          // sideways speed (px/frame) past which the shark turns
                                 //       to face the way it is moving
const BUILD_TAG = '2026-12-08-sharkwp-a'; // bumped on every deploy (matches index.html ?v=)
// ======================================================================

const SHEET_SPRITE = 'sharkboy.png';
// A single 48x64 cell for now; the shark sits in x 1..43, y 32..52 and faces
// right. Extra 48px cells added to the right of the sheet (same crop box)
// would be picked up and looped automatically.
const SHEET_CELL_W = 48;
const SHEET_FRAME = { x: 1, y: 32, w: 43, h: 21 };
const BACKDROP_SPRITE = 'aquariumbackdropsprite.png';

let backdrop = null;
let frames = [];
let shark = null;

let gotData = false; // true once motion sensor readings start arriving
let rxDeg = 0;
let ryDeg = 0;
let shakeTimer = 0; // frames of lift left after the last shake pulse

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

// ----------------------------------------------------------------------
//  SIDE SHAKES: moving the phone left or right pushes the shark that way
// ----------------------------------------------------------------------
// The phone's own left-right speed is estimated by adding up its sideways
// acceleration over time (fading over SIDE_MEMORY so drift can't build up).
// A shake's two halves have opposite acceleration, but the FAST half has the
// higher speed — and only speed past SIDE_DEADZONE pushes the shark, curved by
// SIDE_CURVE — so quick strokes toward a side win clearly over slow returns.
// p5 only exposes acceleration without gravity, and phones disagree on its
// sign (some report every axis flipped), so this listens to devicemotion
// itself: the gravity a phone reports (accelerationIncludingGravity minus
// acceleration) is compared with the phone's up direction from beta/gamma,
// which tells us whether to trust the sign or flip it.
let phoneVel = 0;          // estimated phone speed along the screen, m/s (+ = right)
let lastMotionAt = 0;
let accelSign = 1;         // +1 if this phone reports motion the standard way, -1 if flipped

window.addEventListener('devicemotion', (e) => {
  const a = e.acceleration;
  if (!window.sensorsEnabled || !a || a.x === null || a.y === null) return;

  // Real time between samples (the event's own interval is ms on some phones,
  // seconds on others), capped so a pause can't turn into a huge step.
  const now = performance.now();
  const dt = Math.min(Math.max((now - lastMotionAt) / 1000, 0.005), 0.05);
  lastMotionAt = now;

  const g = e.accelerationIncludingGravity;
  if (gotData && g && g.x !== null) {
    const b = rxDeg * Math.PI / 180;
    const c = ryDeg * Math.PI / 180;
    const dot = (g.x - a.x) * (-Math.cos(b) * Math.sin(c))
              + (g.y - a.y) * Math.sin(b)
              + ((g.z || 0) - (a.z || 0)) * Math.cos(b) * Math.cos(c);
    if (Math.abs(dot) > 4) accelSign = dot > 0 ? 1 : -1;
  }

  let h = screenRightAccel(a) * accelSign; // m/s², + = toward the screen's right edge
  if (Math.abs(h) < 0.3) h = 0;            // sensor noise while holding still
  phoneVel = (phoneVel + h * dt) * Math.exp(-dt / SIDE_MEMORY);
});

// The phone's acceleration along the screen's left-right axis, as the player
// sees it (+ = toward the right edge of the screen). Which phone axis that is
// depends on which way the phone was turned into landscape.
function screenRightAccel(a) {
  let angle = typeof window.orientation === 'number' ? window.orientation
            : (screen.orientation ? screen.orientation.angle : 0);
  angle = ((angle % 360) + 360) % 360;
  if (angle === 90) return -a.y;  // turned anticlockwise: phone top points left
  if (angle === 270) return a.y;  // turned clockwise: phone top points right
  if (angle === 180) return -a.x;
  return a.x;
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
  setShakeThreshold(SHAKE_ACCEL); // p5's deviceShaken() uses the same feel knob
  if (window.isDesktop) showDesktopQr({ label: '' });

  const sheet = await loadSprite(SHEET_SPRITE);
  const cells = sheet ? max(1, floor(sheet.width / SHEET_CELL_W)) : 0;
  frames = [];
  for (let i = 0; i < cells; i++) frames.push(sheetFrame(sheet, i));
  backdrop = await loadSprite(BACKDROP_SPRITE);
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

// The floor line, in canvas px: the top edge of the dark floor band drawn in the
// backdrop. The shark stops above it (never swims into the floor) and its shadow
// is drawn on it — one helper so clamp and shadow can never drift apart.
function floorY(s) {
  return s.y + s.h * FLOOR_FRACTION;
}

function makeShark() {
  const s = stageRect();
  const size = min(s.w, s.h) * SPRITE_SIZE;
  const aspect = SHEET_FRAME.h / SHEET_FRAME.w; // 21 / 43 — long and flat
  shark = {
    x: s.x + s.w / 2,    // start in the middle of the room
    y: s.y + s.h * 0.45, // start mid-air — it drifts down to the floor on its own
    vx: 0,
    vy: 0,
    facing: 1,           // 1 = facing right (as drawn), -1 = flipped to face left
    w: size,
    h: size * aspect
  };
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  const s = stageRect();
  shark.w = min(s.w, s.h) * SPRITE_SIZE;
  shark.h = shark.w * (SHEET_FRAME.h / SHEET_FRAME.w);
  shark.x = constrain(shark.x, s.x + shark.w / 2, s.x + s.w - shark.w / 2);
  shark.y = constrain(shark.y, s.y + shark.h / 2, floorY(s) - shark.h / 2);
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
  fill(190, 81, 47); // aquarium teal, shown only if the backdrop fails to load
  rect(s.x, s.y, s.w, s.h);
  if (backdrop) image(backdrop, s.x, s.y, s.w, s.h);

  rxDeg = degrees(rotationX);
  ryDeg = degrees(rotationY);
  trackSensorData();
  trackPhoneUp();

  // Portrait: freeze the room and ask for landscape (or for the rotation
  // lock to be switched off) until the page turns sideways.
  if (isPortrait()) {
    shark.vx = 0;
    drawShadow(s);
    drawShark();
    drawRotatePrompt();
    return;
  }

  trackShake();

  // Side shakes: fast phone movement left/right pushes the shark that way, in
  // proportion to how fast; then it glides to a stop.
  const fast = abs(phoneVel) - SIDE_DEADZONE;
  if (fast > 0) {
    shark.vx += Math.sign(phoneVel) * Math.pow(fast, SIDE_CURVE) * SIDE_GAIN * SIDE_SHAKE_DIRECTION;
  }
  if (keyIsDown(LEFT_ARROW)) shark.vx -= 0.4;  // desktop stand-in for side shakes
  if (keyIsDown(RIGHT_ARROW)) shark.vx += 0.4;
  shark.vx = constrain(shark.vx, -MAX_SIDE_SPEED, MAX_SIDE_SPEED) * SIDE_FRICTION;
  if (abs(shark.vx) < 0.02) shark.vx = 0;
  shark.x += shark.vx;

  // Turn to face the way it is swimming; keep the last facing while it drifts.
  if (abs(shark.vx) > TURN_SPEED) shark.facing = Math.sign(shark.vx);

  // Up = shaking, down = a slow sink back to the floor.
  if (shakeTimer > 0) shakeTimer--;
  if (shakeTimer > 0) shark.vy -= LIFT;
  else shark.vy += GRAVITY;
  if (keyIsDown(DOWN_ARROW)) shark.vy += 0.15; // desktop: speed up the descent
  shark.vy = constrain(shark.vy, -MAX_CLIMB, MAX_FALL);
  shark.y += shark.vy;

  stopAtBounds(s);

  drawClimbGauge(s);
  drawShadow(s);
  drawShark();
}

// Rotation readings are still needed (for rotation-lock detection), just not
// for movement.
function trackSensorData() {
  if (!window.sensorsEnabled || gotData) return;
  if (abs(rxDeg) > 0.5 || abs(ryDeg) > 0.5 || abs(degrees(rotationZ)) > 0.5) {
    gotData = true;
  }
}

// Shake = climb. A firm shake of the phone keeps the lift timer topped up and
// the shark rises; the moment shaking stops the timer runs out and gravity takes
// over. Reads p5's own acceleration globals (user acceleration, no gravity).
function trackShake() {
  if (keyIsDown(UP_ARROW)) {
    shakeTimer = SHAKE_HOLD; // desktop stand-in for shaking
    return;
  }
  if (!window.sensorsEnabled) return;
  const ax = accelerationX || 0;
  const ay = accelerationY || 0;
  const az = accelerationZ || 0;
  if (sqrt(ax * ax + ay * ay + az * az) > SHAKE_ACCEL) shakeTimer = SHAKE_HOLD;
}

// p5-phone also fires this callback on its own shake detection — same timer,
// so either path keeps the shark climbing.
function deviceShaken() {
  if (window.sensorsEnabled) shakeTimer = SHAKE_HOLD;
}

// Walls stop side drift, the stage top stops its climb, and the floor line
// stops its fall so it never sinks into the floor band.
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

// Wordless climb gauge (top-left): the dot rides up the line while the shark
// climbs and sinks below the centre mark as it settles back down.
function drawClimbGauge(s) {
  const cx = s.x + 30;
  const cy = s.y + 34;
  const span = 22;

  stroke(0, 0, 88, 60);
  strokeWeight(1);
  line(cx, cy - span, cx, cy + span);
  line(cx - 6, cy, cx + 6, cy);

  noStroke();
  fill(0, 0, 95, 85);
  circle(cx, cy + constrain(shark.vy / MAX_CLIMB, -1, 1) * span, 10); // vy < 0 = rising = up
}

// The shark's shadow on the floor: shrinks and fades the higher it swims, so
// altitude reads at a glance without any text.
function drawShadow(s) {
  const span = floorY(s) - s.y;
  const alt = span > 0 ? constrain((floorY(s) - shark.y) / span, 0, 1) : 0;
  const k = 1 - alt * 0.55;
  noStroke();
  fill(195, 70, 10, 40 * k); // dark tint on the teal floor
  ellipse(shark.x, floorY(s), shark.w * 0.85 * k, shark.w * 0.18 * k);
}

// Frames loop constantly (the shark is one frame for now).
function currentFrame() {
  if (!frames.length) return null;
  return frames[floor(frameCount / (60 / ANIM_FPS)) % frames.length];
}

function drawShark() {
  push();
  translate(shark.x, shark.y);
  rotate(constrain(shark.vx * SPRITE_LEAN, -0.25, 0.25)); // banks into side drift
  scale(shark.facing, 1);                                  // art faces right; flip for left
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

// Taps only keep the screen awake and (on Android) push for landscape — there
// is no tilt to re-centre and no direction to flip any more.
function mousePressed() {
  keepScreenOn();
  if (isPortrait()) lockLandscape(); // Android: fullscreen + orientation lock need a tap
  return false;
}
