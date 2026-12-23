// The duck. Margaret is scared of birds.

const duckLine = deck(antics.duck_lines || ['HONK']);
const scaredLine = deck(antics.scared_lines || ['!!!']);

function friendCanvas(id, spec) {
  const c = document.getElementById(id);
  c.width = spec.W; c.height = spec.H;
  c.style.width = spec.W * PS + 'px'; c.style.height = spec.H * PS + 'px';
  c.style.visibility = 'hidden';
  return c;
}

function paintFriend(c, spec, grid, x, y, flip) {
  const cx = c.getContext('2d');
  cx.clearRect(0, 0, spec.W, spec.H);
  grid.forEach((k, i) => {
    if (k) {
      cx.fillStyle = MF.PAL[k]; cx.fillRect(i % spec.W, Math.floor(i / spec.W), 1, 1);
    }
  });
  const ox = flip ? spec.W - spec.ox : spec.ox;
  const left = snap(x - ox * PS), top = snap(y - spec.oy * PS);
  c.style.transform = `translate(${left}px, ${top}px) scaleX(${flip ? -1 : 1})`;
  c.style.visibility = 'visible';
}

const duckEl = friendCanvas('duck', MF.DUCK);
let duck = null;   // stage goes 'enter', 'chase', 'proud', 'leave'

function startDuck() {
  const side = M.x < W / 2 ? 1 : -1;   // barges in from the far side
  setTarget(M.x, M.y);
  duck = {
    x: side > 0 ? W + 60 : -60,
    y: clamp(M.y + rand(-40, 40), 120, H - 30),
    vx: 0,
    vy: 0,
    face: -side,
    stage: 'enter',
    until: 0,
    honkUntil: 0,
    nextHonk: 0,
  };
}

function honk(t) {
  duck.honkUntil = t + 0.45; duck.nextHonk = t + rand(1.8, 2.8);
  emote(duckLine(), 1.3, { x: clamp(duck.x + duck.face * 10 * PS, 60, W - 60), y: duck.y - 24 * PS });
}

// pick the escape spot that is far from the duck and doesn't run past it
function fleeSpot() {
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < 14; i++) {
    const p = onScreenPoint(90);
    const toSpot = Math.atan2(p.y - M.y, p.x - M.x);
    const toDuck = Math.atan2(duck.y - M.y, duck.x - M.x);
    const score = dist(p.x, p.y, duck.x, duck.y)
      + Math.min(400, dist(p.x, p.y, M.x, M.y))
      - 500 * Math.max(0, Math.cos(toSpot - toDuck));
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function runScared() {
  const t = now();
  if (!duck) {
    startIdle('sit'); return;
  }
  if (duck.stage === 'chase') {
    const close = dist(M.x, M.y, duck.x, duck.y) < 110;
    if (dist(M.x, M.y, M.tx, M.ty) < 25 || (close && t > (duck.dodge || 0))) {
      const p = fleeSpot();
      setTarget(p.x, p.y, 'flee');
      duck.dodge = t + 0.8;
    }
  } else if (duck.stage === 'proud' || duck.stage === 'leave') {
    if (dist(M.x, M.y, M.tx, M.ty) > 40 && M.tier === 'flee') setTarget(M.x, M.y);
  }
}

function updateDuck(t, dt) {
  if (!duck) return;
  if (sceneRunning || (idleTask !== 'duck' && duck.stage !== 'leave')) duck.stage = 'leave';
  let tx = duck.x, ty = duck.y, speed = 0;
  if (duck.stage === 'enter') {
    tx = M.x;
    ty = M.y;
    speed = 110;
    if (duck.x > 40 && duck.x < W - 40) {
      honk(t);
      emote(scaredLine(), 1.6);
      hop(260);
      duck.stage = 'chase'; duck.until = t + 9;
      const p = fleeSpot(); setTarget(p.x, p.y, 'flee');
    }
  } else if (duck.stage === 'chase') {
    tx = M.x;
    ty = M.y;
    speed = 265;
    if (dist(duck.x, duck.y, M.x, M.y) < 50) speed = 120;   // never actually catches her
    if (t > duck.nextHonk) {
      honk(t);
      if (Math.random() < 0.4) emote(scaredLine(), 1.3);
    }
    if (t > duck.until) {
      duck.stage = 'proud';
      duck.until = t + 1.6;
      honk(t);
    }
  } else if (duck.stage === 'proud') {
    if (t > duck.until) duck.stage = 'leave';
  } else {
    const out = duck.x < W / 2 ? -80 : W + 80;
    tx = out; speed = 130;
    if (Math.abs(duck.x - out) < 8) {
      duck = null; duckEl.style.visibility = 'hidden';
      if (!sceneRunning && idleTask === 'duck') {
        emote('phew'); startIdle('sit');
      }
      return;
    }
  }
  const d = dist(duck.x, duck.y, tx, ty) || 1;
  const k = Math.min(1, dt * 6);
  duck.vx += ((tx - duck.x) / d * speed - duck.vx) * k;
  duck.vy += ((ty - duck.y) / d * speed - duck.vy) * k;
  duck.x += duck.vx * dt; duck.y += duck.vy * dt;
  if (Math.abs(duck.vx) > 15) duck.face = duck.vx > 0 ? 1 : -1;
  const v = Math.hypot(duck.vx, duck.vy);
  const step = Math.floor(t * (v > 180 ? 10 : 6)) % 2;
  const grid = MF.duck({ step, still: v < 15, honk: t < duck.honkUntil });
  paintFriend(duckEl, MF.DUCK, grid, duck.x, duck.y, duck.face < 0);
}
