// Clicks. The window ignores the mouse except when it is over Margaret, a note,
// a photo or the speech bubble, so everything else on the computer still works.

let userIdle = 0, stealOK = true;
let arrived = null;   // where the pointer was when Margaret wandered under it
let mouseX = -1, mouseY = -1, ignoring = true, dragging = false;
document.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  if (pace !== 'full') updateIgnore();
});
setInterval(async () => {
  const c = await api.getCursor();
  mouseX = c.x;
  mouseY = c.y;
  userIdle = c.idle;
  stealOK = c.steal;
}, 120);

function overSprite(x, y) {
  const r = sprite.getBoundingClientRect();
  if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return false;
  const px = Math.floor((x - r.left) * DPR), py = Math.floor((y - r.top) * DPR);
  try {
    return sc.getImageData(px, py, 1, 1).data[3] > 30;
  } catch { return false; }
}
let prevMouse = { x: -1, y: -1, t: 0 };
function updateIgnore() {
  let interactive = dragging;
  if (!interactive && mouseX >= 0) {
    const el = document.elementFromPoint(mouseX, mouseY);
    if (el && el.closest('.item, #bubble.interactive:not(.hidden)')) {
      interactive = true; arrived = null;
    }
    else if (el === sprite && overSprite(mouseX, mouseY)) {
      // If she walked under a resting pointer, clicks still go to the app below.
      // She only catches clicks once you actually move the pointer on her.
      if (!arrived) {
        const hot = dist(mouseX, mouseY, prevMouse.x, prevMouse.y) > 2;
        arrived = { x: mouseX, y: mouseY, hot };
      }
      if (dist(mouseX, mouseY, arrived.x, arrived.y) > 4) arrived.hot = true;
      interactive = arrived.hot;
    } else arrived = null;
  }
  if (now() - prevMouse.t > 0.15) prevMouse = { x: mouseX, y: mouseY, t: now() };
  if (nabbing) interactive = false;
  if (interactive === ignoring) {
    ignoring = !interactive;
    api.setIgnore(ignoring);
  }
}

// ---------- clicking Margaret ----------
const clickLine = deck(config.click_lines || ['hi!']);
let streak = 0, totalClicks = 0, lastClick = 0, reactTimer = null;
sprite.addEventListener('mousedown', (e) => {
  if (!overSprite(e.clientX, e.clientY)) return;
  if (e.button === 2 || e.ctrlKey) {
    api.showMenu(); return;
  }
  const tc = now();
  totalClicks++;
  // keep clicking and things escalate: 5 in a row brings the duck, 10 drops in a rock.
  // (Extra time after the duck arrives, because she's busy running away.)
  if (tc - lastClick > (streak >= 5 ? 20 : 4)) streak = 0;
  streak++;
  lastClick = tc;
  clearTimeout(reactTimer);
  if (M.sleeping) {
    M.sleeping = false; idleUntil = 0;
  }
  M.happy = 1.4;
  hop(240);
  if (antics.enabled !== false) {
    if (streak === 5 && antics.duck !== false && doAntic('duck')) {
      bubble.classList.add('hidden');
      emote('uh oh', 1.6);
      return;
    }
    if (streak >= 10) {
      streak = 0;
      if (antics.rock !== false && doAntic('rock', true)) {
        bubble.classList.add('hidden'); return;
      }
    }
  }
  sparkle(M.x, headTopY() + 15, 5);
  // she only talks every 8th click; otherwise she just does something
  if (totalClicks % 8 === 0) {
    if (!sceneRunning || bubble.classList.contains('hidden')) quickSay(clickLine(), 3200);
    return;
  }
  // wait a beat first, so quick clicking doesn't send her running mid-click
  reactTimer = setTimeout(() => {
    if (sceneRunning || !ready || !appeared) return;
    if (['duck', 'rock', 'nab', 'skate'].includes(idleTask)) return;
    M.spin = false; M.flopUntil = 0;
    const r = antics.enabled === false ? 'hearts' : reaction();
    startIdle(r);
    if (r === 'zoomies') idleUntil = now() + rand(1.6, 2.6);
    if (r === 'hearts') idleUntil = now() + 2;
  }, 650);
});
const reaction = deck(['zoomies', 'tail', 'zoomies', 'hearts', 'tail', 'trip']);
