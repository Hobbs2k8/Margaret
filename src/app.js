// The main loop, her menu, and getting everything started.

// Go easy on the battery: full speed only for fast action, half speed for strolling,
// and just a few frames a second while she sits or naps.
function choosePace() {
  const running = M.moving > 0.05 && TIERS[M.tier].speed > 100;
  if (M.drag || M.skate || M.spin || M.hop > 0 || running) return 'full';
  if (dragging || nabbing || duck || rock?.stage === 'fall') return 'full';

  const walking = M.moving > 0.02 || dist(M.x, M.y, M.tx, M.ty) > 4;
  const talking = M.talking || !bubble.classList.contains('hidden');
  const effects = particles.length || ice.length || Math.abs(cloth.vx) > 2;
  if (walking || talking || effects || (rock && rock.stage !== 'done')) return 'stroll';
  return 'rest';
}
function nextFrame() {
  pace = choosePace();
  if (pace === 'full') requestAnimationFrame(frame);
  else setTimeout(() => requestAnimationFrame(frame), pace === 'stroll' ? 24 : 110);
}

let last = now();
function frame() {
  const t = now();
  const dt = Math.min(pace === 'rest' ? 0.15 : 0.05, t - last);
  last = t;

  // (not ready = still strolling in after a restart)
  if (!sceneRunning && appeared && ready) runIdle(dt);
  if (sceneRunning) {
    if (nabbing) {
      nabbing = false;
      M.lockDir = null;
    }
    M.spin = false;
  }

  if (M.skate) updateSkate(t, dt);
  move(t, dt);
  blinkAndSmile(dt);
  drawMargaret(t);
  if (M.drag) pullItem();
  updateDuck(t, dt);
  updateRock(t, dt);
  sprite.style.visibility = appeared ? 'visible' : 'hidden';
  drawEffects(t, dt);

  placeBubble();
  updateIgnore();
  nextFrame();
}

// ---------- her menu ----------
api.on('replay', () => {
  token.cancelled = true;
  sceneRunning = false;
  bubble.classList.add('hidden');
  clearItems();
  state = { ...state, nextScene: 0, nextAt: Date.now() + 1500, items: [] };
  api.setState({ nextAt: state.nextAt });
  releaseDrag(); nabbing = false;
  // walk off, the story will bring her back
  setTarget(offscreenX(offscreenSide()), M.y, 'trot');
  setTimeout(() => { appeared = false; }, 1400);
});
// "Send in the duck" / "Give her a rock" from her menu
function doAntic(name, drop) {
  if (!appeared || sceneRunning || !ready || (name === 'duck' && duck)) return false;
  if (name === 'rock' && rock && rock.stage !== 'done') return false;
  nabbing = false;
  M.lockDir = null;
  M.spin = false;
  M.flopUntil = 0;
  const i = firstAntics.indexOf(name);
  if (i >= 0) firstAntics.splice(i, 1);
  startIdle(name);
  if (drop) dropRock();
  return true;
}
api.on('antic', (name) => doAntic(name));
// "Skip the story": drop everything and just be a companion
api.on('skip-story', async () => {
  token.cancelled = true;
  bubble.classList.add('hidden');
  if (M.drag) {
    M.drag.el.remove(); releaseDrag();
  }
  state.nextScene = scenes.length;
  api.setState({ nextScene: state.nextScene });
  while (sceneRunning) await sleep(50);
  if (!appeared || M.x < 0 || M.x > W) {
    ready = false;
    await enter({ cancelled: false });
    ready = true;
  }
  lastAntic = now() - ANTIC_EVERY / 2;
  startIdle('wander');
  emote('♥');
});
api.on('skip', () => {
  skipNow = true;
  state.nextAt = Date.now();
});

// ---------- test aids (npm run test-story) ----------
if (fast) {
  window.__m = M;
  window.__idle = startIdle;
  window.__s = () => ({
    pose,
    idleTask,
    sceneRunning,
    ready,
    appeared,
    streak,
    totalClicks,
    talking: !bubble.classList.contains('hidden'),
    cloth: [cloth.x.toFixed(1), cloth.y.toFixed(1)],
    duck: duck && duck.stage,
    rock: rock && rock.stage,
  });
}

// MARGARET_DEMO=1: cycle through every emote and effect.
if (demo) {
  const all = [
    mischief.cursor_lines,
    mischief.paw_print_lines,
    antics.zoomies_lines,
    antics.tail_chase_lines,
    antics.trip_lines,
  ].flatMap((lines) => lines || []);
  let k = 0;
  setInterval(() => {
    emote(all[k++ % all.length]);
    if (k % 3 === 0) {
      heart(headScreenX(), headTopY()); heart(headScreenX() + 10, headTopY());
    }
    if (k % 4 === 0) sparkle(M.x, headTopY() + 20, 6);
    if (k % 5 === 0) zzz(headScreenX(), headTopY());
    muddyUntil = now() + 5;
  }, 1300);
}

// ---------- start ----------
for (const it of state.items) {
  items.push(it); addItem(it, false);
}
requestAnimationFrame(frame);
setInterval(storyTick, 1000);

async function begin() {
  if ((state.nextScene || 0) > 0) {
    // already met her: just stroll back in and keep her company
    await enter(token);
    startIdle('wander');
  }
  ready = true;
}
begin();
