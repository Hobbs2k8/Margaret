// Plays the scenes in story.yaml, one after another.

const NEXT_DELAY = 2;   // seconds between closing the last window and the next scene
const FIRST_DELAY = fast ? 2 : Number(config.first_scene_delay_seconds ?? 8);

const scenes = config.scenes || [];
let sceneRunning = false;
let token = { cancelled: false };
let appeared = false;
let state = api.getState();   // saved progress
if (!Array.isArray(state.items)) state.items = [];

function offscreenSide() {
  return M.x < W / 2 ? -1 : 1;
}

function offscreenX(side) { return side < 0 ? -70 * SCALE : W + 70 * SCALE; }

function resolvePlace(where) {
  if (where && typeof where === 'object') {
    return { x: clamp(Number(where.x ?? 0.5), 0, 1) * W, y: clamp(Number(where.y ?? 0.6), 0, 1) * H };
  }
  switch (String(where || 'center')) {
    case 'center': return { x: W * 0.5, y: H * 0.62 };
    case 'left': return { x: W * 0.2, y: H * 0.65 };
    case 'right': return { x: W * 0.8, y: H * 0.65 };
    case 'offscreen': return { x: offscreenX(offscreenSide()), y: M.y };
    case 'random': default: { const p = onScreenPoint(160); return p; }
  }
}

async function enter(tok) {
  const side = Math.random() < 0.5 ? -1 : 1;
  M.x = offscreenX(side); M.y = rand(H * 0.5, H * 0.8);
  M.tx = M.x;
  M.ty = M.y;
  M.vx = M.vy = 0;
  M.facing = -side;
  M.dir = side < 0 ? 0 : Math.PI; resetFeet();
  appeared = true;
  const p = { x: side < 0 ? W * rand(0.22, 0.35) : W * rand(0.65, 0.78), y: M.y };
  await walkTo(p.x, p.y, 'walk', tok);
}

async function runStep(step, tok) {
  if (tok.cancelled) return;
  if (typeof step === 'string') return say(step, tok);
  const [kind] = Object.keys(step);
  const v = step[kind];
  switch (kind) {
    case 'say': {
      const lines = Array.isArray(v) ? v : [v];
      setTarget(M.x, M.y);
      for (const l of lines) {
        if (tok.cancelled) break;
        await say(l, tok);
      }
      break;
    }
    case 'note': {
      const n = typeof v === 'object' ? v : { text: v };
      const note = { type: 'note', text: fill(n.text), title: fill(n.title), from: fill(n.from) };
      await fetchAndDrop(note, tok);
      break;
    }
    case 'photo': {
      const p = typeof v === 'object' ? v : { file: v };
      await fetchAndDrop({ type: 'photo', file: p.file }, tok);
      break;
    }
    case 'skate': {
      startSkate(Number(v) || 9);
      await waitUntil(() => !M.skate, tok, 40);
      M.skate = null;
      break;
    }
    case 'hearts': {
      const n = Number(v) || 8;
      M.happy = n * 0.25;
      for (let i = 0; i < n && !tok.cancelled; i++) {
        heart(headScreenX() + rand(-12, 12), headTopY()); await sleep(180);
      }
      await sleep(600);
      break;
    }
    case 'walk': {
      const p = resolvePlace(v);
      await walkTo(p.x, p.y, 'walk', tok, 25);
      break;
    }
    case 'run': {
      const p = resolvePlace(v);
      await walkTo(p.x, p.y, 'trot', tok, 25);
      break;
    }
    case 'wait': {
      const end = Date.now() + (Number(v) || 1) * 1000 * (fast ? 0.5 : 1);
      while (Date.now() < end && !tok.cancelled) await sleep(50);
      break;
    }
    case 'hop': {
      for (let i = 0; i < (Number(v) || 1) && !tok.cancelled; i++) {
        hop(260); await sleep(520);
      }
      break;
    }
    case 'enter': {
      if (!appeared || M.x < 0 || M.x > W) await enter(tok);
      break;
    }
    case 'leave': {
      await walkTo(offscreenX(offscreenSide()), M.y, 'walk', tok, 20);
      break;
    }
    default:
      api.log(`Unknown step "${kind}" in story.yaml — skipping it`);
  }
}

async function playScene(i) {
  sceneRunning = true;
  const tok = (token = { cancelled: false });
  M.sleeping = false;
  nabbing = false;
  muddyUntil = 0;
  M.lockDir = null;
  M.spin = false;
  M.flopUntil = 0;
  M.skate = null;
  api.log(`Playing scene ${i + 1}: ${scenes[i].name || ''}`);
  if (!appeared || M.x < -20 || M.x > W + 20) await enter(tok);
  for (const step of scenes[i].steps || []) {
    if (tok.cancelled) break;
    await runStep(step, tok);
  }
  if (!tok.cancelled) {
    state.nextScene = i + 1;
    api.setState({ nextScene: state.nextScene });
    lastAntic = now() - ANTIC_EVERY / 2;   // the duck and rock come a little while after the story
    startIdle('wander');
  }
  releaseDrag();
  sceneRunning = false;
}

let closedAt = 0, skipNow = false, ready = false;
async function storyTick() {
  if (sceneRunning) return;
  const n = state.nextScene || 0;
  if (n >= scenes.length) return;
  if (n > 0) {
    // the next scene waits until everything she brought has been closed
    if (!skipNow) {
      if (!ready || items.length || dragging) {
        closedAt = 0; return;
      }
      if (!closedAt) closedAt = Date.now();
      if (Date.now() - closedAt < NEXT_DELAY * 1000) return;
    }
    skipNow = false; closedAt = 0;
    return playScene(n);
  }
  if (!state.nextAt) {
    state.nextAt = Date.now() + FIRST_DELAY * 1000;
    api.setState({ nextAt: state.nextAt });
  }
  if (Date.now() >= state.nextAt) await playScene(n);
}
