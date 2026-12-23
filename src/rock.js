// Her rock. She finds it, carries it, and pushes it around.

const rockLine = deck(antics.rock_lines || ['my rock ♥']);
const rockEl = friendCanvas('rock', MF.ROCK);
const ROCK_GAP = 16;  // art pixels between her feet and the rock while pushing
let rock = null;   // { x, y, a, dir, stage, stop, pause, pushes, goneAt }

function startRock() {
  const dir = M.x < W / 2 ? 1 : -1;
  const y = clamp(M.y, 160, H - 30);
  rock = { x: M.x + dir * 150, y, a: 0, dir, stage: 'goto', pushes: 0, goneAt: 0 };
  setTarget(rock.x - dir * ROCK_GAP * PS, y, 'walk');
}

// falls out of the sky, bounces, and then she goes to get it
function dropRock() {
  rock.x = clamp(rock.x, 60, W - 60);
  rock.stage = 'fall';
  rock.lift = rock.y + 20;
  rock.vy = 0;
  setTarget(M.x, M.y);
  emote('?', 1);
}

function runRock() {
  const t = now();
  if (!rock) {
    startIdle('sit'); return;
  }
  const there = Math.abs(M.x - M.tx) < 7 && Math.abs(M.y - M.ty) < 7;
  const go = (dx) => setTarget(clamp(M.x + rock.dir * dx, 90, W - 90), rock.y, 'walk');
  if (rock.stage === 'goto' && there) {
    rock.stage = 'look';
    rock.pause = t + 0.8;
    emote('?', 1);
  } else if (rock.stage === 'look' && t > rock.pause) {
    rock.stage = 'carry';
    hop(160);
    go(150);            // picks it up in her mouth
  } else if (rock.stage === 'carry' && there) {
    rock.stage = 'drop';
    rock.x = M.x + rock.dir * ROCK_GAP * PS;
    rock.vy = 0;
    rock.pause = t + 0.8;
  } else if ((rock.stage === 'drop' || rock.stage === 'rest') && t > rock.pause) {
    if (rock.pushes >= 3) {
      rock.stage = 'done'; rock.goneAt = t + 25;
      hop(200);
      M.happy = 2;
      emote(rockLine());
      startIdle('sit');
    } else {
      rock.stage = 'push';
      rock.pushes++;
      go(rand(110, 190));
    }
  } else if (rock.stage === 'push' && there) {
    rock.stage = 'rest'; rock.pause = t + rand(0.4, 0.8);
  }
}

function updateRock(t, dt) {
  if (!rock) return;
  if (rock.stage === 'fall') {
    rock.vy += 1500 * dt;
    rock.lift -= rock.vy * dt;
    rock.a += 4 * dt;
    if (rock.lift <= 0) {
      if (rock.vy > 260) {
        if (rock.vy > 700) {
          sparkle(rock.x, rock.y - 10, 8);
          hop(260);
          emote('!!!', 1.2);
        }
        rock.vy *= -0.32; rock.lift = 0.5;
      } else {
        rock.lift = 0;
        rock.vy = 0;
        rock.stage = 'goto';
        rock.dir = rock.x > M.x ? 1 : -1;
        setTarget(rock.x - rock.dir * ROCK_GAP * PS, rock.y, 'trot');
      }
    }
  }
  if (rock.stage !== 'done' && (sceneRunning || idleTask !== 'rock')) {
    rock.stage = 'done'; rock.goneAt = t + 5;
  }
  let lift = 0;
  if (rock.stage === 'carry') {
    const m = mouth();
    rock.x = m.x + rock.dir * 4 * PS; lift = Math.max(0, rock.y - m.y - 4 * PS);
    rock.lift = lift;
  } else {
    if (rock.lift > 0 && rock.stage !== 'fall') {
      rock.vy = (rock.vy || 0) + 900 * dt; rock.lift = Math.max(0, rock.lift - rock.vy * dt);
    }
    lift = rock.lift || 0;
    if (rock.stage === 'push') {
      const nx = M.x + rock.dir * ROCK_GAP * PS;
      if ((nx - rock.x) * rock.dir > 0) {
        rock.a += (nx - rock.x) / (4.8 * PS); rock.x = nx;
      }  // rolls as it's shoved
    }
  }
  const left = rock.goneAt ? rock.goneAt - t : 9;
  if (left <= 0) {
    rock = null;
    rockEl.style.visibility = 'hidden';
    return;
  }
  rockEl.style.opacity = left > 1 ? 1 : left > 0.5 ? 0.6 : 0.3;
  paintFriend(rockEl, MF.ROCK, MF.rock(rock.a), rock.x, rock.y - lift, false);
}
