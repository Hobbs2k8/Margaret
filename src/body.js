// Margaret's body: where she is, how she walks, and how her bandana swings.
// The movement follows the same ideas as Desktop Goose (steer toward a target, plant
// each foot and step it on its own), rewritten from scratch for a red panda.

const M = {
  x: -120, y: H * 0.7,
  vx: 0, vy: 0,
  tx: -120, ty: H * 0.7,
  facing: 1,
  moving: 0,
  hop: 0, hopV: 0,
  blink: 0, nextBlink: 2,
  talking: false,
  happy: 0,
  drag: null,          // the note/photo she's pulling in: { item, el, w, side, top, baseY }
  sleeping: false,
  dir: 0,              // heading in radians (0 = right, PI/2 = toward the viewer)
  lockDir: null,       // hold the heading (walking backwards while dragging the cursor)
  spin: false,         // chasing her own tail
  ext: 0,              // 0..1 stretching forward when running
  still: 0,            // seconds standing still
  tier: 'walk',
  feet: null,
};
// Speed tiers straight from Desktop Goose: walk / run / charge.
const TIERS = {
  walk: { speed: 80, accel: 1300, step: 0.2 },
  trot: { speed: 200, accel: 1300, step: 0.2 },
  dash: { speed: 400, accel: 2300, step: 0.1 },
  flee: { speed: 330, accel: 2000, step: 0.1 },
};

function setTarget(x, y, speed = 'walk') {
  M.tx = x;
  M.ty = y;
  M.tier = TIERS[speed] ? speed : 'walk';
}

// ---- feet: each pair is planted on the ground and steps on its own (diagonal pairs trot) ----
const FOOT_LAYOUT = [[4, 2.6], [4, -2.6], [-4, -2.6], [-4, 2.6]]; // [forward, side] in art pixels
const PAIRS = [[0, 2], [1, 3]];
function footHome(i) {
  const fx = Math.cos(M.dir), fy = Math.sin(M.dir);
  const [f, sd] = FOOT_LAYOUT[i];
  return { x: M.x + (fx * f - fy * sd) * PS, y: M.y + (fy * 0.5 * f + fx * 0.5 * sd) * PS };
}
function resetFeet() {
  M.feet = FOOT_LAYOUT.map((_, i) => ({ ...footHome(i), lift: 0 }));
  M.stepPair = -1;
}
function solveFeet(t) {
  if (!M.feet) resetFeet();
  // quick little steps: never let her body outrun her feet
  const stepTime = TIERS[M.tier].step < 0.15 ? 0.1 : 0.24;   // calm waddle, quick scamper when charging
  if (M.stepPair < 0) {
    for (let p = 0; p < 2; p++) {
      const pair = PAIRS[(p + (M.lastPair + 1 || 0)) % 2];
      if (pair.some((i) => {
        const h = footHome(i); return dist(M.feet[i].x, M.feet[i].y, h.x, h.y) > 2.2 * PS;
      })) {
        M.stepPair = PAIRS.indexOf(pair);
        M.stepStart = t;
        M.stepFrom = pair.map((i) => ({ x: M.feet[i].x, y: M.feet[i].y }));
        break;
      }
    }
    return;
  }
  const pair = PAIRS[M.stepPair];
  const u = Math.min(1, (t - M.stepStart) / stepTime);
  // cubic ease in-out, like the goose
  const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  pair.forEach((i, k) => {
    const h = footHome(i);
    const from = M.stepFrom[k];
    const d = dist(from.x, from.y, h.x, h.y) || 1;
    // overshoot a little
    const to = {
      x: h.x + (h.x - from.x) / d * 1.8 * PS,
      y: h.y + (h.y - from.y) / d * 1.8 * PS,
    };
    M.feet[i].x = from.x + (to.x - from.x) * e;
    M.feet[i].y = from.y + (to.y - from.y) * e;
    M.feet[i].lift = Math.sin(Math.PI * u) * 1.5;
  });
  if (u >= 1) {
    pair.forEach((i) => {
      M.feet[i].lift = 0;
      if (t < muddyUntil) {
        prints.push({ x: M.feet[i].x, y: M.feet[i].y, a: M.dir + Math.PI / 2, born: t });
        if (prints.length > 160) prints.shift();
      }
    });
    M.lastPair = M.stepPair;
    M.stepPair = -1;
  }
}

function hop(power = 260) {
  if (M.hop <= 0.5) { M.hopV = power; }
}

// where her mouth is on screen, for carrying and dragging things
function mouth() {
  const a = lastRig ? lastRig.mouth : { x: 14 * Math.cos(M.dir), y: 9 };
  return { x: M.x + a.x * PS, y: M.y - a.y * PS - M.hop };
}

// The loose tip of her bandana is a little weight on a spring: it trails behind when she
// moves, bounces with her steps, lifts when she drops out of a hop, and settles when she stops.
const cloth = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0 };

function swingCloth(t, dt) {
  if (dt <= 0) return;
  const jump = Math.abs(M.x - cloth.px) > 60;                       // just appeared somewhere else
  const sx = jump ? 0 : (M.x - cloth.px) / dt / PS, sy = jump ? 0 : (M.y - cloth.py) / dt / PS;
  cloth.px = M.x; cloth.py = M.y;
  const run = Math.min(1, Math.hypot(sx, sy) / 160);
  let tx = clamp(-sx * 0.03, -4.5, 4.5);
  let ty = clamp(-sy * 0.012, -1.5, 0.6) - 2.2 * run * run;           // the wind lifts it when she runs
  if (M.stepPair >= 0) {
    tx += (M.stepPair ? 0.7 : -0.7); ty -= 0.4;
  }  // sways with each step
  if (run > 0.6) ty += Math.sin(t * 22) * 0.9;                       // and flutters
  if (M.hop > 0) ty += clamp(M.hopV * 0.008, -3, 0.8);
  if (M.spin || M.skate?.stage === 'spin') {
    tx += Math.cos(M.dir) * -3; ty -= 2;
  }
  const n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n;
  for (let i = 0; i < n; i++) {
    cloth.vx += ((tx - cloth.x) * 130 - cloth.vx * 9) * h;
    cloth.vy += ((ty - cloth.y) * 130 - cloth.vy * 11) * h;
    cloth.x = clamp(cloth.x + cloth.vx * h, -5, 5); cloth.y = clamp(cloth.y + cloth.vy * h, -3, 1);
  }
}

// Accelerate straight at the target, capped at the tier's speed, and settle on arrival.
function move(t, dt) {
  const tier = TIERS[M.tier];
  const dx = M.tx - M.x, dy = M.ty - M.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    M.vx += dx / d * tier.accel * dt;
    M.vy += dy / d * tier.accel * dt;
    const sp = Math.hypot(M.vx, M.vy), cap = Math.min(tier.speed, d * 6);
    if (sp > cap) {
      M.vx *= cap / sp;
      M.vy *= cap / sp;
    }
  } else {
    M.vx *= Math.pow(0.0001, dt);
    M.vy *= Math.pow(0.0001, dt);
  }
  M.x += M.vx * dt;
  M.y += M.vy * dt;
  const speed = Math.hypot(M.vx, M.vy);
  M.moving += ((speed > 12 ? 1 : 0) - M.moving) * Math.min(1, dt * 8);
  M.still = speed < 6 ? M.still + dt : 0;

  // turn smoothly toward where she's going (the goose lerps 25% per tick)
  if (M.spin) M.dir += 11 * dt;
  else if (M.lockDir != null) M.dir = M.lockDir;
  else if (d > 6) {
    const want = Math.atan2(dy, dx);
    const diff = Math.atan2(Math.sin(want - M.dir), Math.cos(want - M.dir));
    M.dir += diff * (1 - Math.pow(0.75, dt * 120));
  }
  M.dir = Math.atan2(Math.sin(M.dir), Math.cos(M.dir));
  if (Math.abs(Math.cos(M.dir)) > 0.15) M.facing = Math.cos(M.dir) >= 0 ? 1 : -1;

  // stretch forward when running (the goose's neck)
  const stretch = (tier.speed >= 200 && speed > 100) || M.drag ? 1 : 0;
  M.ext += (stretch - M.ext) * (1 - Math.pow(0.925, dt * 120));

  if (M.skate) {      // skates glide: feet stay under her, pushing off with one back leg at a time
    resetFeet();
    if (M.skate.stage === 'glide') M.feet[Math.floor(t * 2.2) % 2 ? 2 : 3].lift = 2;
  } else solveFeet(t);
  swingCloth(t, dt);

  if (M.hop > 0 || M.hopV > 0) {
    M.hopV -= 1500 * dt;
    M.hop += M.hopV * dt;
    if (M.hop <= 0) {
      M.hop = 0;
      M.hopV = 0;
    }
  }
}

function blinkAndSmile(dt) {
  M.nextBlink -= dt;
  if (M.nextBlink <= 0) {
    M.blink = 1;
    M.nextBlink = rand(2.2, 5.5);
    if (Math.random() < 0.2) M.nextBlink = 0.25;   // sometimes twice
  }
  M.blink = Math.max(0, M.blink - dt * 7);
  M.happy = Math.max(0, M.happy - dt);
}

async function waitUntil(fn, token, timeoutSec = 30) {
  const start = now();
  while (!fn()) {
    if (token?.cancelled) return false;
    if (now() - start > timeoutSec) return false;
    await sleep(30);
  }
  return true;
}
async function walkTo(x, y, speed, token, timeoutSec = 25) {
  setTarget(x, y, speed);
  return waitUntil(() => dist(M.x, M.y, x, y) < 6, token, timeoutSec);
}
