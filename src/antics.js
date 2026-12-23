// What she gets up to on her own: wandering, napping, zoomies, stealing the pointer.

const cursorLine = deck(mischief.cursor_lines || ['mine now!']);
const muddyLine = deck(mischief.paw_print_lines || ['oops, muddy paws']);
const zoomLine = deck(antics.zoomies_lines || ['ZOOMIES!!']);
const tailLine = deck(antics.tail_chase_lines || ['I almost had it']);
const tripLine = deck(antics.trip_lines || ['I meant to do that']);

let idleTask = 'wander';
let idleUntil = 0;
let pauseUntil = 0;
let lastNab = now() - 60 * 3;
let lastMud = now() - 60;
let muddyUntil = 0;
let nabbing = false;

const STEAL_EVERY = (fast ? 0.6 : Number(mischief.steal_cursor_every_minutes ?? 12)) * 60;
const ANTIC_EVERY = (fast ? 0.3 : Number(antics.every_minutes ?? 5)) * 60;
let lastAntic = now() - ANTIC_EVERY / 2;
const MUD_EVERY = (fast ? 0.5 : Number(mischief.paw_prints_every_minutes ?? 9)) * 60;

// The duck and the rock always come first, so you're sure to see both.
const firstAntics = [];
if (antics.enabled !== false && antics.duck !== false) firstAntics.push('duck');
if (antics.enabled !== false && antics.rock !== false) firstAntics.push('rock');

function pickIdle() {
  const t = now();
  // during the story she just potters about while you read; the antics come after
  if ((state.nextScene || 0) < scenes.length) return Math.random() < 0.7 ? 'wander' : 'sit';
  if (firstAntics.length && t - lastAntic > ANTIC_EVERY) return firstAntics.shift();
  // Mostly calm: wandering, sitting, napping. Antics (and their emotes) only
  // after a cooldown, so she's charming rather than noisy.
  const options = [['wander', 6], ['sit', 3], ['nap', 1]];
  if (t - lastAntic > ANTIC_EVERY) {
    options.push(['hearts', 1.5]);
    if (antics.enabled !== false) {
      options.push(['zoomies', 1], ['tail', 1], ['trip', 0.8]);
      if (antics.skate !== false) options.push(['skate', 1.2]);
      if (antics.duck !== false) options.push(['duck', 1.5]);
      if (antics.rock !== false) options.push(['rock', 1.5]);
    }
  }
  // only when nobody is using the mouse or keyboard
  const canSteal = mischief.steal_cursor !== false && stealOK && userIdle >= 10;
  if (canSteal && t - lastNab > STEAL_EVERY) options.push(['nab', 4]);
  if (mischief.paw_prints !== false && t - lastMud > MUD_EVERY) options.push(['mud', 3]);
  const total = options.reduce((a, o) => a + o[1], 0);
  let r = Math.random() * total;
  for (const [name, w] of options) {
    if ((r -= w) <= 0) return name;
  }
  return 'wander';
}

function onScreenPoint(margin = 120) {
  // keep clear of wherever you're working
  let p;
  for (let i = 0; i < 8; i++) {
    p = { x: rand(margin, W - margin), y: rand(margin + 80, H - 40) };
    if (dist(p.x, p.y, mouseX, mouseY) > 180) break;
  }
  return p;
}

function startIdle(task) {
  idleTask = task;
  const t = now();
  if (!['wander', 'sit', 'nap'].includes(task)) lastAntic = t;
  M.sleeping = false; M.skate = null;
  switch (task) {
    case 'wander':
      idleUntil = t + rand(15, 35);
      pauseUntil = 0;
      break;
    case 'hearts':
      idleUntil = t + 3.5;
      setTarget(M.x, M.y);
      M.happy = 3;
      break;
    case 'sit':
      idleUntil = t + rand(5, 10);
      setTarget(M.x, M.y);
      break;
    case 'nap':
      idleUntil = t + rand(18, 40);
      setTarget(M.x, M.y);
      break;
    case 'nab':
      idleUntil = t + 12;
      nabStage = 'chase';
      lastNab = t;
      break;
    case 'zoomies': {
      idleUntil = t + rand(4, 6);
      const p = onScreenPoint(); setTarget(p.x, p.y, 'dash');
      emote(zoomLine());
      break;
    }
    case 'skate':
      idleUntil = t + 25;
      startSkate(9);
      break;
    case 'duck':
      idleUntil = t + 30;
      startDuck();
      break;
    case 'rock':
      idleUntil = t + 45;
      startRock();
      break;
    case 'tail':
      idleUntil = t + rand(2.5, 3.5);
      setTarget(M.x, M.y);
      spinNext = t;
      break;
    case 'trip': {
      idleUntil = t + 4.5;
      tripAt = t + rand(0.8, 1.4);
      tripped = false;
      const dir = M.x < W / 2 ? 1 : -1;
      setTarget(clamp(M.x + dir * 400, 80, W - 80), M.y, 'trot');
      break;
    }
    case 'mud': {
      idleUntil = t + rand(7, 10);
      muddyUntil = idleUntil;
      lastMud = t;
      const p = onScreenPoint(); setTarget(p.x, p.y, 'trot');
      emote(muddyLine());
      break;
    }
  }
}

let nabStage = 'chase', nabEnd = 0, nabTo = null;
let spinNext = 0, tripAt = 0, tripped = false;
function runIdle(dt) {
  const t = now();
  if (t > idleUntil && idleTask !== 'nab') {
    if (idleTask === 'tail') {
      M.spin = false;
      hop(200);
      emote(tailLine());
    }
    if (idleTask === 'zoomies') {
      hop(260); M.happy = 1.5;
    }
    startIdle(pickIdle());
    return;
  }

  switch (idleTask) {
    case 'wander':
      if (pauseUntil) {
        if (t > pauseUntil) {
          pauseUntil = 0;
          // pick a nearby point, like Desktop Goose's wander
          const maxWalk = rand(1, 5) * TIERS.walk.speed;
          let p = onScreenPoint();
          const d = dist(M.x, M.y, p.x, p.y);
          if (d > maxWalk) {
            p.x = M.x + (p.x - M.x) / d * maxWalk; p.y = M.y + (p.y - M.y) / d * maxWalk;
          }
          setTarget(p.x, p.y, 'walk');
        }
      } else if (dist(M.x, M.y, M.tx, M.ty) < 8) {
        pauseUntil = t + rand(1, 3.5);
      }
      break;
    case 'hearts':
      if (Math.random() < dt * 4) heart(headScreenX() + rand(-12, 12), headTopY());
      break;
    case 'nap':
      M.sleeping = true;
      if (Math.random() < dt * 0.6) zzz(headScreenX(), headTopY());
      break;
    case 'mud':
      if (dist(M.x, M.y, M.tx, M.ty) < 10) {
        const p = onScreenPoint(); setTarget(p.x, p.y, 'trot');
      }
      break;
    case 'skate':
      if (!M.skate) startIdle('sit');
      break;
    case 'duck': runScared(); break;
    case 'rock': runRock(); break;
    case 'nab':
      runNab(dt);
      break;
    case 'zoomies':
      if (dist(M.x, M.y, M.tx, M.ty) < 20) {
        const p = onScreenPoint(); setTarget(p.x, p.y, 'dash');
        if (Math.random() < 0.5) hop(180);
      }
      break;
    case 'tail':
      // spin around chasing her own tail
      if (t > spinNext) {
        M.spin = true;
        spinNext = t + 0.4;
        if (Math.random() < 0.3) hop(120);
      }
      break;
    case 'trip':
      if (!tripped && t > tripAt) {
        tripped = true;
        M.flopUntil = t + 1.6;
        M.vx = M.vy = 0; setTarget(M.x, M.y);
        sparkle(M.x, M.y - 10, 6);
      }
      if (tripped && t > M.flopUntil && t < M.flopUntil + 0.1) {
        hop(160); emote(tripLine());
      }
      break;
  }
}

// She grabs the mouse pointer and drags it a little way, then lets go.
function runNab() {
  const t = now();
  if (userIdle < 1 || !stealOK) {   // you want your mouse back: let go right away
    nabbing = false;
    M.lockDir = null;
    nabStage = 'done';
    startIdle('sit');
    return;
  }
  if (nabStage === 'chase') {
    const mo = mouth();
    setTarget(mouseX - (mo.x - M.x), mouseY - (mo.y - M.y), 'dash');
    const m = mouth();
    if (dist(m.x, m.y, mouseX, mouseY) < 16 * SCALE) {
      nabStage = 'drag';
      nabbing = true;
      nabEnd = t + rand(1.6, 2.6);
      const dir = M.x < W / 2 ? 1 : -1;
      nabTo = {
        x: clamp(M.x - dir * rand(160, 320), 80, W - 80),
        y: clamp(M.y + rand(-120, 120), 150, H - 30),
      };
      M.lockDir = M.dir; // walk backwards while pulling, like the goose
      setTarget(nabTo.x, nabTo.y, 'walk');
      M.happy = 0;
    } else if (t > idleUntil) {
      nabStage = 'done'; startIdle('wander');
    }
  } else if (nabStage === 'drag') {
    const m = mouth();
    api.warpCursor(m.x, m.y);
    if (t > nabEnd || dist(M.x, M.y, nabTo.x, nabTo.y) < 8) {
      nabbing = false;
      M.lockDir = null;
      nabStage = 'done';
      hop(220); M.happy = 1.5;
      emote(cursorLine());
      startIdle('sit');
    }
  }
}
