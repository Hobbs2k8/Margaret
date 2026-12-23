// Margaret's brain: movement, idle behaviors, the story scenes, notes/photos,
// speech bubbles, hearts, paw prints and cursor mischief.
// Movement and the "fetch something from off-screen" routine follow the same
// ideas as Desktop Goose (steer toward a target, wander + pause, walk off an
// edge and come back with something), rewritten from scratch for a red panda.

(async function () {
  const api = window.margaret;
  const { config, storyUrl, fast, demo, bounds } = await api.getConfig();

  // ---------------- config & placeholders ----------------
  const character = config.character || {};
  const NAME = character.name || 'Margaret';
  const SCALE = Number(character.size) || 1;
  const MP = window.MargaretPixel;
  const P = MP.palette(character.fur_color || '#e0782f', character.bandana_letters || '#a81c30');
  const PS = Math.max(1, Math.round(2 * SCALE));   // screen pixels per art pixel
  const mischief = config.mischief || {};

  function ageOn(dateStr) {
    if (!config.her_birthday) return '';
    const b = new Date(String(config.her_birthday instanceof Date ? config.her_birthday.toISOString().slice(0, 10) : config.her_birthday) + 'T12:00:00');
    const appear = config.appear_on instanceof Date ? config.appear_on.toISOString().slice(0, 10) : String(config.appear_on || '');
    // no date set: count a birthday that's up to two weeks away, in case she opens it early
    const d = new Date(Math.max(Date.now() + (appear ? 0 : 14 * 864e5), new Date(appear + 'T12:00:00').getTime() || 0));
    let age = d.getFullYear() - b.getFullYear();
    if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) age--;
    return String(age);
  }
  const words = {
    name: config.her_name || 'you',
    you: config.your_name || 'someone who loves you',
    character: NAME,
    age: ageOn(),
    ...(config.words || {}),
  };
  const fill = (text) => String(text ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in words ? words[k] : m));

  const NEXT_DELAY = 2;   // seconds between closing the last window and the next scene
  const FIRST_DELAY = fast ? 2 : Number(config.first_scene_delay_seconds ?? 8);

  // ---------------- canvases ----------------
  const fx = document.getElementById('fx');
  const fxc = fx.getContext('2d');
  const sprite = document.getElementById('margaret');
  const sc = sprite.getContext('2d', { willReadFrequently: true });
  const bubble = document.getElementById('bubble');
  const bubbleCanvas = document.getElementById('bubble-canvas');
  const bctx = bubbleCanvas.getContext('2d');
  const PF = window.PixelFont;
  const MF = window.MargaretFriends;
  const INK = '#3a2028', HALO = '#fff8ec';
  const itemsLayer = document.getElementById('items');
  const DPR = window.devicePixelRatio || 1;

  let W = bounds.width, H = bounds.height;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    fx.width = W * DPR; fx.height = H * DPR;
    fx.style.width = W + 'px'; fx.style.height = H + 'px';
  }
  resize();
  window.addEventListener('resize', resize);

  const HOP_ROOM = 14; // art pixels of headroom for hopping
  const SPR_W = MP.GW * PS, SPR_H = (MP.GH + HOP_ROOM) * PS;
  const ORIGIN_X = MP.OX * PS, ORIGIN_Y = (MP.OY + 1 + HOP_ROOM) * PS;
  sprite.width = SPR_W * DPR; sprite.height = SPR_H * DPR;
  sprite.style.width = SPR_W + 'px'; sprite.style.height = SPR_H + 'px';

  // Pixel frames are built once and cached as tiny canvases.
  const frameCache = new Map();
  function frameCanvas(f) {
    const key = JSON.stringify(f);
    let c = frameCache.get(key);
    if (c) return c;
    const g = MP.build(f);
    c = document.createElement('canvas');
    c.width = MP.GW; c.height = MP.GH;
    const cx = c.getContext('2d');
    const img = cx.createImageData(MP.GW, MP.GH);
    for (let i = 0; i < g.length; i++) {
      if (!g[i]) continue;
      const n = parseInt(P[g[i]].slice(1), 16);
      img.data[i * 4] = (n >> 16) & 255; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    if (frameCache.size > 300) frameCache.clear();
    frameCache.set(key, c);
    return c;
  }
  let pose = 'walk';
  let lastRig = null;      // anchors from the most recent walking frame
  function anchor() {
    if (pose === 'walk' && lastRig) return { headTop: lastRig.headTop, headX: lastRig.headX };
    const a = MP.anchors[pose];
    return { headTop: a.headTop, headX: a.headX * M.facing };
  }
  function headTopY() { return M.y - anchor().headTop * PS - M.hop; }
  function headScreenX() { return M.x + anchor().headX * PS; }
  const rigCanvas = document.createElement('canvas');
  rigCanvas.width = MP.GW; rigCanvas.height = MP.GH;
  const rigCtx = rigCanvas.getContext('2d');
  const rigImg = rigCtx.createImageData(MP.GW, MP.GH);
  const palRGB = {};
  for (const k in P) { const n = parseInt(P[k].slice(1), 16); palRGB[k] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  // ---------------- Margaret's body state ----------------
  const M = {
    x: -120, y: H * 0.7,
    vx: 0, vy: 0,
    tx: -120, ty: H * 0.7,
    speed: 75,
    facing: 1, facingSmooth: 1,
    phase: 0,
    moving: 0,
    hop: 0, hopV: 0,
    blink: 0, nextBlink: 2,
    talking: false,
    happy: 0,
    drag: null,          // the note/photo she's pulling in: { item, el, w, side, top, baseY }
    sleeping: false,
    look: 0,
    lockFacing: null,
    dir: 0,              // heading in radians (0 = right, PI/2 = toward the viewer)
    lockDir: null,       // hold the heading (walking backwards while dragging the cursor)
    spin: false,         // chasing her own tail
    ext: 0,              // 0..1 stretching forward when running
    still: 0,            // seconds standing still
    tier: 'walk',
    feet: null,
  };
  if (fast) window.__m = M;
  // Speed tiers straight from Desktop Goose: walk / run / charge.
  const TIERS = {
    walk: { speed: 80, accel: 1300, step: 0.2 },
    trot: { speed: 200, accel: 1300, step: 0.2 },
    dash: { speed: 400, accel: 2300, step: 0.1 },
    flee: { speed: 330, accel: 2000, step: 0.1 },
  };

  function setTarget(x, y, speed = 'walk') {
    M.tx = x; M.ty = y; M.tier = TIERS[speed] ? speed : 'walk';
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
        if (pair.some((i) => { const h = footHome(i); return dist(M.feet[i].x, M.feet[i].y, h.x, h.y) > 2.2 * PS; })) {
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
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; // cubic ease in-out, like the goose
    pair.forEach((i, k) => {
      const h = footHome(i);
      const from = M.stepFrom[k];
      const d = dist(from.x, from.y, h.x, h.y) || 1;
      const to = { x: h.x + (h.x - from.x) / d * 1.8 * PS, y: h.y + (h.y - from.y) / d * 1.8 * PS }; // overshoot a little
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
  function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function hop(power = 260) {
    if (M.hop <= 0.5) { M.hopV = power; }
  }

  // Shuffled deck so random picks don't repeat back-to-back (like Desktop Goose's Deck).
  function deck(list) {
    let order = [], i = 0;
    return () => {
      if (!list.length) return undefined;
      if (i >= order.length) {
        const last = order[order.length - 1];
        order = list.map((_, k) => k).sort(() => Math.random() - 0.5);
        if (order.length > 1 && order[0] === last) order.push(order.shift());
        i = 0;
      }
      return list[order[i++]];
    };
  }
  const clickLine = deck(config.click_lines || ['hi!']);
  const cursorLine = deck(mischief.cursor_lines || ['mine now!']);
  const muddyLine = deck(mischief.paw_print_lines || ['oops, muddy paws']);
  const antics = config.antics || {};
  const zoomLine = deck(antics.zoomies_lines || ['ZOOMIES!!']);
  const tailLine = deck(antics.tail_chase_lines || ['I almost had it']);
  const tripLine = deck(antics.trip_lines || ['I meant to do that']);
  const skateLine = deck(antics.skate_lines || ['wheee']);
  const duckLine = deck(antics.duck_lines || ['HONK']);
  const scaredLine = deck(antics.scared_lines || ['!!!']);
  const rockLine = deck(antics.rock_lines || ['my rock ♥']);

  // ---------------- effects: hearts, sparkles, paw prints ----------------
  const particles = [];
  const prints = [];
  // Everything floats on a pixel grid that matches her sprite.
  const snap = (v) => Math.round(v / PS) * PS;
  function heart(x, y) {
    particles.push({ kind: 'glyph', tks: ['♥'], x, y, vx: rand(-10, 10), vy: rand(-45, -30), born: now(), life: 2.4, wob: rand(0, 6), halo: true });
  }
  function sparkle(x, y, n = 10) {
    for (let i = 0; i < Math.min(n, 8); i++) {
      const a = rand(0, Math.PI * 2), sp = rand(50, 120);
      particles.push({ kind: 'spark', tks: ['✦'], x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, born: now(), life: rand(0.5, 0.8) });
    }
  }
  function zzz(x, y) {
    particles.push({ kind: 'glyph', tks: PF.tokens(Math.random() < 0.5 ? 'z' : 'Z'), x, y, vx: rand(6, 12), vy: -16, born: now(), life: 2.6, wob: rand(0, 6), halo: true });
  }
  // a little ASCII emote that floats up from her head and fades
  function emote(text, life = 2.2, at = null) {
    const tks = PF.tokens(fill(text));
    if (!tks.length) return;
    const w = PF.width(tks) * PS;
    particles.push({ kind: 'emote', tks, x: (at ? at.x : headScreenX()) - w / 2, y: (at ? at.y : headTopY()) - 10 * PS, vx: 0, vy: -14, born: now(), life, wob: 0, halo: true });
  }
  const PAW = PF.glyph('🐾');
  function drawPaw(ctx, x, y, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#7a4a2a';
    const u = Math.max(1, Math.round(PS / 2));
    const ox = snap(x) - 2 * u, oy = snap(y) - 4 * u;
    for (const [px, py] of PAW.px) ctx.fillRect(ox + px * u, oy + py * u, u, u);
    ctx.globalAlpha = 1;
  }

  // ---------------- speech bubble ----------------
  let bubbleSkip = null;
  bubble.addEventListener('click', () => bubbleSkip && bubbleSkip());

  // The bubble is drawn in the pixel font on its own canvas.
  const BUBBLE_MAX = 110;          // font pixels per line
  let bubbleLines = [], bubbleShown = 0, bubbleTail = -1, bubbleSize = null;
  function setBubbleText(text) {
    bubbleLines = PF.wrap(text, BUBBLE_MAX);
    bubbleSize = PF.bubbleSize(bubbleLines);
    bubbleShown = 0; bubbleTail = -1;
    const w = (bubbleSize.w + 1) * PS, h = (bubbleSize.h + PF.TAIL_H) * PS;
    bubbleCanvas.width = w * DPR; bubbleCanvas.height = h * DPR;
    bubbleCanvas.style.width = w + 'px'; bubbleCanvas.style.height = h + 'px';
  }
  function drawBubbleNow(tail) {
    let left = bubbleShown;
    const partial = bubbleLines.map((ln) => { const take = Math.max(0, Math.min(ln.length, left)); left -= take; return ln.slice(0, take); });
    bctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bctx.clearRect(0, 0, bubbleCanvas.width, bubbleCanvas.height);
    PF.drawBubble(bctx, partial, PS, tail, { sizeLines: bubbleLines });
    bubbleTail = tail;
  }
  function totalTokens() { return bubbleLines.reduce((n, l) => n + l.length, 0); }

  function placeBubble(force) {
    if (bubble.classList.contains('hidden') || !bubbleSize) return;
    const bw = (bubbleSize.w + 1) * PS, bh = (bubbleSize.h + PF.TAIL_H) * PS;
    const headX = headScreenX();
    const left = snap(clamp(headX - bw / 2, 8, W - bw - 8));
    let top = snap(headTopY() - bh - 2 * PS);
    if (top < 8) top = 8;
    bubble.style.transform = `translate(${left}px, ${top}px)`;
    const tail = Math.round((headX - left) / PS);
    if (force || tail !== bubbleTail) drawBubbleNow(tail);
  }

  async function say(text, token) {
    text = fill(text);
    M.talking = true;
    setBubbleText(text);
    bubble.classList.remove('hidden');
    placeBubble(true);
    let skipped = false;
    bubbleSkip = () => { skipped = true; };
    const all = bubbleLines.flat();
    const total = all.length;
    for (let i = 0; i <= total; i++) {
      if (token?.cancelled) break;
      if (skipped) { bubbleShown = total; placeBubble(true); break; }
      bubbleShown = i;
      placeBubble(true);
      const ch = all[i - 1];
      await sleep(ch === '.' || ch === '!' || ch === '?' ? 150 : ch === ',' ? 90 : 30);
    }
    M.talking = false;
    skipped = false;
    const hold = clamp(1400 + text.length * 45, 2200, 7500) * (fast ? 0.6 : 1);
    const start = Date.now();
    while (!skipped && !token?.cancelled && Date.now() - start < hold) await sleep(50);
    bubble.classList.add('hidden');
    bubbleSkip = null;
    await sleep(250);
  }

  function quickSay(text, ms = 2600) {
    // a short remark that doesn't block anything (used for click lines)
    if (sceneRunning && !bubble.classList.contains('hidden')) return;
    setBubbleText(fill(text));
    bubbleShown = totalTokens();
    bubble.classList.remove('hidden');
    placeBubble(true);
    M.talking = true;
    setTimeout(() => { M.talking = false; }, Math.min(ms, 900));
    clearTimeout(quickSay._t);
    quickSay._t = setTimeout(() => { if (!bubbleSkip) bubble.classList.add('hidden'); }, ms);
  }

  // ---------------- notes & photos ----------------
  let items = [];
  function saveItems() { api.setState({ items }); }

  function addItem(item, animate = true) {
    const el = document.createElement('div');
    el.className = 'item ' + item.type;
    el.style.setProperty('--rot', item.rot + 'deg');
    el.style.left = item.x + 'px';
    el.style.top = item.y + 'px';
    if (!animate) el.style.animation = 'none';

    // Plain windows: an opened JPEG, or an opened text file.
    const bar = document.createElement('div');
    bar.className = 'titlebar';
    bar.textContent = item.type === 'note' ? (item.title || 'note.txt') : item.file;
    el.appendChild(bar);
    if (item.type === 'note') {
      const page = document.createElement('div');
      page.className = 'page';
      page.textContent = item.text.trim() + (item.from ? '\n\n' + item.from : '');
      el.appendChild(page);
    } else {
      const img = document.createElement('img');
      img.src = storyUrl + 'photos/' + encodeURIComponent(item.file);
      img.onerror = () => {
        const miss = document.createElement('div');
        miss.className = 'missing';
        miss.textContent = `put "${item.file}" in the story/photos folder`;
        img.replaceWith(miss);
      };
      el.appendChild(img);
    }

    const close = document.createElement('div');
    close.className = 'close'; close.textContent = '✕';
    close.addEventListener('pointerdown', (e) => e.stopPropagation());
    close.addEventListener('click', () => {
      if (M.drag?.item === item) releaseDrag();
      el.style.animation = '';
      el.classList.add('closing');
      items = items.filter((i) => i.id !== item.id);
      saveItems();
      setTimeout(() => el.remove(), 260);
    });
    el.appendChild(close);

    // drag around
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      if (M.drag?.item === item) { releaseDrag(); emote('!?'); }
      drag = { dx: e.clientX - item.x, dy: e.clientY - item.y };
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      el.style.animation = 'none';
      itemsLayer.appendChild(el); // bring to front
      dragging = true;
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      item.x = clamp(e.clientX - drag.dx, -150, W - 60);
      item.y = clamp(e.clientY - drag.dy, -20, H - 40);
      el.style.left = item.x + 'px'; el.style.top = item.y + 'px';
    });
    const end = () => {
      if (!drag) return;
      drag = null; dragging = false;
      el.classList.remove('dragging');
      items = items.filter((i) => i.id !== item.id).concat([item]);
      saveItems();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);

    itemsLayer.appendChild(el);
    return el;
  }

  function clearItems() { items = []; itemsLayer.innerHTML = ''; }

  // ---------------- click-through handling ----------------
  // The window ignores the mouse except when it's over Margaret, a note,
  // a photo or the speech bubble.
  let userIdle = 0, stealOK = true;
  let arrived = null;   // where the pointer was when Margaret wandered under it
  let mouseX = -1, mouseY = -1, ignoring = true, dragging = false;
  document.addEventListener('mousemove', (e) => { mouseX = e.clientX; mouseY = e.clientY; if (pace !== 'full') updateIgnore(); });
  setInterval(async () => {
    const c = await api.getCursor();
    mouseX = c.x; mouseY = c.y; userIdle = c.idle; stealOK = c.steal;
  }, 120);

  function overSprite(x, y) {
    const r = sprite.getBoundingClientRect();
    if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return false;
    const px = Math.floor((x - r.left) * DPR), py = Math.floor((y - r.top) * DPR);
    try { return sc.getImageData(px, py, 1, 1).data[3] > 30; } catch { return false; }
  }
  let prevMouse = { x: -1, y: -1, t: 0 };
  function updateIgnore() {
    let interactive = dragging;
    if (!interactive && mouseX >= 0) {
      const el = document.elementFromPoint(mouseX, mouseY);
      if (el && el.closest('.item, #bubble.interactive:not(.hidden)')) { interactive = true; arrived = null; }
      else if (el === sprite && overSprite(mouseX, mouseY)) {
        // If she walked under a resting pointer, clicks still go to the app below.
        // She only catches clicks once you actually move the pointer on her.
        if (!arrived) arrived = { x: mouseX, y: mouseY, hot: dist(mouseX, mouseY, prevMouse.x, prevMouse.y) > 2 };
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

  // ---------------- clicking Margaret ----------------
  let streak = 0, totalClicks = 0, lastClick = 0, reactTimer = null;
  sprite.addEventListener('mousedown', (e) => {
    if (!overSprite(e.clientX, e.clientY)) return;
    if (e.button === 2 || e.ctrlKey) { api.showMenu(); return; }
    const tc = now();
    totalClicks++;
    // keep clicking and things escalate: 5 in a row brings the duck, 10 drops in a rock.
    // (Extra time after the duck arrives, because she's busy running away.)
    if (tc - lastClick > (streak >= 5 ? 20 : 4)) streak = 0;
    streak++;
    lastClick = tc;
    clearTimeout(reactTimer);
    if (M.sleeping) { M.sleeping = false; idleUntil = 0; }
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
        if (antics.rock !== false && doAntic('rock', true)) { bubble.classList.add('hidden'); return; }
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
      if (sceneRunning || !ready || !appeared || ['duck', 'rock', 'nab', 'skate'].includes(idleTask)) return;
      M.spin = false; M.flopUntil = 0;
      const r = antics.enabled === false ? 'hearts' : reaction();
      startIdle(r);
      if (r === 'zoomies') idleUntil = now() + rand(1.6, 2.6);
      if (r === 'hearts') idleUntil = now() + 2;
    }, 650);
  });
  const reaction = deck(['zoomies', 'tail', 'zoomies', 'hearts', 'tail', 'trip']);

  // ---------------- time helpers ----------------
  const now = () => performance.now() / 1000;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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

  // ---------------- idle behaviors (between scenes) ----------------
  let idleTask = 'wander';
  let idleUntil = 0;
  let pauseUntil = 0;
  let lastNab = now() - 60 * 3;
  let lastMud = now() - 60;
  let lastPetted = 0;
  let muddyUntil = 0;
  let nabbing = false;
  let lastStepSide = 0;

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
    const anticReady = t - lastAntic > ANTIC_EVERY;
    if (anticReady) options.push(['hearts', 1.5]);
    if (anticReady && antics.enabled !== false) options.push(['zoomies', 1], ['tail', 1], ['trip', 0.8]);
    if (anticReady && antics.enabled !== false && antics.skate !== false) options.push(['skate', 1.2]);
    if (anticReady && antics.enabled !== false && antics.duck !== false) options.push(['duck', 1.5]);
    if (anticReady && antics.enabled !== false && antics.rock !== false) options.push(['rock', 1.5]);
    // only when nobody is using the mouse or keyboard
    if (mischief.steal_cursor !== false && stealOK && userIdle >= 10 && t - lastNab > STEAL_EVERY) options.push(['nab', 4]);
    if (mischief.paw_prints !== false && t - lastMud > MUD_EVERY) options.push(['mud', 3]);
    const total = options.reduce((a, o) => a + o[1], 0);
    let r = Math.random() * total;
    for (const [name, w] of options) { if ((r -= w) <= 0) return name; }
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

  if (fast) window.__idle = (task) => startIdle(task);   // test aid
  function startIdle(task) {
    idleTask = task;
    const t = now();
    if (['hearts', 'zoomies', 'tail', 'trip', 'nab', 'mud', 'duck', 'rock', 'skate'].includes(task)) lastAntic = t;
    M.sleeping = false; M.skate = null;
    switch (task) {
      case 'wander': idleUntil = t + rand(15, 35); pauseUntil = 0; break;
      case 'hearts': idleUntil = t + 3.5; setTarget(M.x, M.y); M.happy = 3; break;
      case 'sit': idleUntil = t + rand(5, 10); setTarget(M.x, M.y); break;
      case 'nap': idleUntil = t + rand(18, 40); setTarget(M.x, M.y); break;
      case 'nab': idleUntil = t + 12; nabStage = 'chase'; lastNab = t; break;
      case 'zoomies': {
        idleUntil = t + rand(4, 6);
        const p = onScreenPoint(); setTarget(p.x, p.y, 'dash');
        emote(zoomLine());
        break;
      }
      case 'skate': idleUntil = t + 25; startSkate(9); break;
      case 'duck': idleUntil = t + 30; startDuck(); break;
      case 'rock': idleUntil = t + 45; startRock(); break;
      case 'tail': idleUntil = t + rand(2.5, 3.5); setTarget(M.x, M.y); spinNext = t; break;
      case 'trip': {
        idleUntil = t + 4.5; tripAt = t + rand(0.8, 1.4); tripped = false;
        const dir = M.x < W / 2 ? 1 : -1;
        setTarget(clamp(M.x + dir * 400, 80, W - 80), M.y, 'trot');
        break;
      }
      case 'mud': {
        idleUntil = t + rand(7, 10); muddyUntil = idleUntil; lastMud = t;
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
      if (idleTask === 'tail') { M.spin = false; hop(200); emote(tailLine()); }
      if (idleTask === 'zoomies') { hop(260); M.happy = 1.5; }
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
            if (d > maxWalk) { p.x = M.x + (p.x - M.x) / d * maxWalk; p.y = M.y + (p.y - M.y) / d * maxWalk; }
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
        if (dist(M.x, M.y, M.tx, M.ty) < 10) { const p = onScreenPoint(); setTarget(p.x, p.y, 'trot'); }
        break;
      case 'skate': if (!M.skate) startIdle('sit'); break;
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
        if (tripped && t > M.flopUntil && t < M.flopUntil + 0.1) { hop(160); emote(tripLine()); }
        break;
    }
  }

  // Margaret grabs the mouse pointer and drags it a little way, then lets go.
  function mouth() {
    const a = lastRig ? lastRig.mouth : { x: 14 * Math.cos(M.dir), y: 9 };
    return { x: M.x + a.x * PS, y: M.y - a.y * PS - M.hop };
  }
  function runNab() {
    const t = now();
    if (userIdle < 1 || !stealOK) {   // you want your mouse back: let go right away
      nabbing = false; M.lockDir = null; nabStage = 'done';
      startIdle('sit');
      return;
    }
    if (nabStage === 'chase') {
      const mo = mouth();
      setTarget(mouseX - (mo.x - M.x), mouseY - (mo.y - M.y), 'dash');
      const m = mouth();
      if (dist(m.x, m.y, mouseX, mouseY) < 16 * SCALE) {
        nabStage = 'drag'; nabbing = true; nabEnd = t + rand(1.6, 2.6);
        const dir = M.x < W / 2 ? 1 : -1;
        nabTo = { x: clamp(M.x - dir * rand(160, 320), 80, W - 80), y: clamp(M.y + rand(-120, 120), 150, H - 30) };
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
        nabbing = false; M.lockDir = null; nabStage = 'done';
        hop(220); M.happy = 1.5;
        emote(cursorLine());
        startIdle('sit');
      }
    }
  }

  // ---------------- ice skating: long curves, a spin, and a not very graceful finish ----------------
  const ice = [];     // the scratches her skates leave, fading out
  function startSkate(seconds) {
    const t = now();
    setTarget(M.x, M.y); M.vx = M.vy = 0;
    M.skate = { until: t + seconds, stage: 'glide', speed: 0, h: M.dir, leg: 0, side: M.x < W / 2 ? 1 : -1, tx: 0, ty: 0 };
    nextCurve();
    emote(skateLine(), 1.8);
  }
  function nextCurve() {   // sweep from side to side in big loops
    const k = M.skate;
    k.tx = W * (k.side > 0 ? rand(0.68, 0.84) : rand(0.16, 0.32));
    k.ty = H * rand(0.42, 0.86);
    k.side *= -1;
  }
  function updateSkate(t, dt) {
    const k = M.skate;
    if (k.stage === 'glide') {
      k.speed += ((t > k.until - 0.8 ? 60 : 270) - k.speed) * Math.min(1, dt * 2);
      const want = Math.atan2(k.ty - M.y, k.tx - M.x);
      const diff = Math.atan2(Math.sin(want - k.h), Math.cos(want - k.h));
      k.h += clamp(diff, -2.6 * dt, 2.6 * dt);
      M.x = clamp(M.x + Math.cos(k.h) * k.speed * dt, 60, W - 60);
      M.y = clamp(M.y + Math.sin(k.h) * k.speed * 0.6 * dt, 130, H - 20);
      if (dist(M.x, M.y, k.tx, k.ty) < 130) nextCurve();
      const p = ice[ice.length - 1];
      if (!p || dist(p.x, p.y, M.x, M.y) > 2.5 * PS) ice.push({ x: M.x, y: M.y, born: t });
      M.dir = k.h;
      if (t > k.until) { k.stage = 'spin'; k.until = t + 1.7; k.spun = 0; }
    } else if (k.stage === 'spin') {
      M.dir += 15 * dt;
      if (t > k.spun) { k.spun = t + 0.45; sparkle(M.x, M.y - 20, 5); }
      if (t > k.until) { k.stage = 'oops'; k.until = t + 1.5; M.flopUntil = k.until; emote('oof', 1.3); }
    } else if (t > k.until) {
      M.skate = null; M.flopUntil = 0;
      hop(260); M.happy = 2.5; emote('ta-da!', 1.8); sparkle(M.x, headTopY(), 8);
    }
    M.tx = M.x; M.ty = M.y; M.vx = M.vy = 0;
  }

  // ---------------- the duck (Margaret is scared of birds) and her rock ----------------
  function friendCanvas(id, spec) {
    const c = document.getElementById(id);
    c.width = spec.W; c.height = spec.H;
    c.style.width = spec.W * PS + 'px'; c.style.height = spec.H * PS + 'px';
    c.style.visibility = 'hidden';
    return c;
  }
  const duckEl = friendCanvas('duck', MF.DUCK), rockEl = friendCanvas('rock', MF.ROCK);
  function paintFriend(c, spec, grid, x, y, flip) {
    const cx = c.getContext('2d');
    cx.clearRect(0, 0, spec.W, spec.H);
    grid.forEach((k, i) => { if (k) { cx.fillStyle = MF.PAL[k]; cx.fillRect(i % spec.W, Math.floor(i / spec.W), 1, 1); } });
    const ox = flip ? spec.W - spec.ox : spec.ox;
    c.style.transform = `translate(${snap(x - ox * PS)}px, ${snap(y - spec.oy * PS)}px) scaleX(${flip ? -1 : 1})`;
    c.style.visibility = 'visible';
  }

  let duck = null;   // { x, y, vx, vy, stage: 'enter' | 'chase' | 'proud' | 'leave', until, honkUntil, nextHonk, face }
  function startDuck() {
    const side = M.x < W / 2 ? 1 : -1;   // barges in from the far side
    setTarget(M.x, M.y);
    duck = { x: side > 0 ? W + 60 : -60, y: clamp(M.y + rand(-40, 40), 120, H - 30), vx: 0, vy: 0, stage: 'enter', until: 0, honkUntil: 0, nextHonk: 0, face: -side };
  }
  function honk(t) {
    duck.honkUntil = t + 0.45; duck.nextHonk = t + rand(1.8, 2.8);
    emote(duckLine(), 1.3, { x: clamp(duck.x + duck.face * 10 * PS, 60, W - 60), y: duck.y - 24 * PS });
  }
  // pick the escape spot that is far from the duck and doesn't run past it
  function fleeSpot() {
    let best = null, bs = -1e9;
    for (let i = 0; i < 14; i++) {
      const p = onScreenPoint(90);
      const toP = Math.atan2(p.y - M.y, p.x - M.x), toD = Math.atan2(duck.y - M.y, duck.x - M.x);
      const sc = dist(p.x, p.y, duck.x, duck.y) + Math.min(400, dist(p.x, p.y, M.x, M.y)) - 500 * Math.max(0, Math.cos(toP - toD));
      if (sc > bs) { bs = sc; best = p; }
    }
    return best;
  }
  function runScared() {
    const t = now();
    if (!duck) { startIdle('sit'); return; }
    if (duck.stage === 'chase') {
      const close = dist(M.x, M.y, duck.x, duck.y) < 110;
      if (dist(M.x, M.y, M.tx, M.ty) < 25 || (close && t > (duck.dodge || 0))) {
        const p = fleeSpot(); setTarget(p.x, p.y, 'flee'); duck.dodge = t + 0.8;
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
      tx = M.x; ty = M.y; speed = 110;
      if (duck.x > 40 && duck.x < W - 40) {
        honk(t); emote(scaredLine(), 1.6); hop(260);
        duck.stage = 'chase'; duck.until = t + 9;
        const p = fleeSpot(); setTarget(p.x, p.y, 'flee');
      }
    } else if (duck.stage === 'chase') {
      tx = M.x; ty = M.y; speed = 265;
      if (dist(duck.x, duck.y, M.x, M.y) < 50) speed = 120;   // never actually catches her
      if (t > duck.nextHonk) { honk(t); if (Math.random() < 0.4) emote(scaredLine(), 1.3); }
      if (t > duck.until) { duck.stage = 'proud'; duck.until = t + 1.6; honk(t); }
    } else if (duck.stage === 'proud') {
      if (t > duck.until) duck.stage = 'leave';
    } else {
      const out = duck.x < W / 2 ? -80 : W + 80;
      tx = out; speed = 130;
      if (Math.abs(duck.x - out) < 8) {
        duck = null; duckEl.style.visibility = 'hidden';
        if (!sceneRunning && idleTask === 'duck') { emote('phew'); startIdle('sit'); }
        return;
      }
    }
    const d = dist(duck.x, duck.y, tx, ty) || 1;
    const k = Math.min(1, dt * 6);
    duck.vx += ((tx - duck.x) / d * speed - duck.vx) * k; duck.vy += ((ty - duck.y) / d * speed - duck.vy) * k;
    duck.x += duck.vx * dt; duck.y += duck.vy * dt;
    if (Math.abs(duck.vx) > 15) duck.face = duck.vx > 0 ? 1 : -1;
    const v = Math.hypot(duck.vx, duck.vy);
    const step = Math.floor(t * (v > 180 ? 10 : 6)) % 2;
    paintFriend(duckEl, MF.DUCK, MF.duck({ step, still: v < 15, honk: t < duck.honkUntil }), duck.x, duck.y, duck.face < 0);
  }

  let rock = null;   // { x, y, a, dir, stage, stop, pause, pushes, goneAt }
  const ROCK_GAP = 16;  // art pixels between her feet and the rock while pushing
  function startRock() {
    const dir = M.x < W / 2 ? 1 : -1;
    const y = clamp(M.y, 160, H - 30);
    rock = { x: M.x + dir * 150, y, a: 0, dir, stage: 'goto', pushes: 0, goneAt: 0 };
    setTarget(rock.x - dir * ROCK_GAP * PS, y, 'walk');
  }
  // falls out of the sky, bounces, and then she goes to get it
  function dropRock() {
    rock.x = clamp(rock.x, 60, W - 60);
    rock.stage = 'fall'; rock.lift = rock.y + 20; rock.vy = 0;
    setTarget(M.x, M.y);
    emote('?', 1);
  }
  function runRock() {
    const t = now();
    if (!rock) { startIdle('sit'); return; }
    const there = Math.abs(M.x - M.tx) < 7 && Math.abs(M.y - M.ty) < 7;
    const go = (dx) => setTarget(clamp(M.x + rock.dir * dx, 90, W - 90), rock.y, 'walk');
    if (rock.stage === 'goto' && there) {
      rock.stage = 'look'; rock.pause = t + 0.8; emote('?', 1);
    } else if (rock.stage === 'look' && t > rock.pause) {
      rock.stage = 'carry'; hop(160); go(150);            // picks it up in her mouth
    } else if (rock.stage === 'carry' && there) {
      rock.stage = 'drop'; rock.x = M.x + rock.dir * ROCK_GAP * PS; rock.vy = 0; rock.pause = t + 0.8;
    } else if ((rock.stage === 'drop' || rock.stage === 'rest') && t > rock.pause) {
      if (rock.pushes >= 3) {
        rock.stage = 'done'; rock.goneAt = t + 25;
        hop(200); M.happy = 2; emote(rockLine()); startIdle('sit');
      } else { rock.stage = 'push'; rock.pushes++; go(rand(110, 190)); }
    } else if (rock.stage === 'push' && there) {
      rock.stage = 'rest'; rock.pause = t + rand(0.4, 0.8);
    }
  }
  function updateRock(t, dt) {
    if (!rock) return;
    if (rock.stage === 'fall') {
      rock.vy += 1500 * dt; rock.lift -= rock.vy * dt; rock.a += 4 * dt;
      if (rock.lift <= 0) {
        if (rock.vy > 260) {
          if (rock.vy > 700) { sparkle(rock.x, rock.y - 10, 8); hop(260); emote('!!!', 1.2); }
          rock.vy *= -0.32; rock.lift = 0.5;
        } else {
          rock.lift = 0; rock.vy = 0; rock.stage = 'goto';
          rock.dir = rock.x > M.x ? 1 : -1;
          setTarget(rock.x - rock.dir * ROCK_GAP * PS, rock.y, 'trot');
        }
      }
    }
    if (rock.stage !== 'done' && (sceneRunning || idleTask !== 'rock')) { rock.stage = 'done'; rock.goneAt = t + 5; }
    let lift = 0;
    if (rock.stage === 'carry') {
      const m = mouth();
      rock.x = m.x + rock.dir * 4 * PS; lift = Math.max(0, rock.y - m.y - 4 * PS);
      rock.lift = lift;
    } else {
      if (rock.lift > 0 && rock.stage !== 'fall') { rock.vy = (rock.vy || 0) + 900 * dt; rock.lift = Math.max(0, rock.lift - rock.vy * dt); }
      lift = rock.lift || 0;
      if (rock.stage === 'push') {
        const nx = M.x + rock.dir * ROCK_GAP * PS;
        if ((nx - rock.x) * rock.dir > 0) { rock.a += (nx - rock.x) / (4.8 * PS); rock.x = nx; }  // rolls as it's shoved
      }
    }
    const left = rock.goneAt ? rock.goneAt - t : 9;
    if (left <= 0) { rock = null; rockEl.style.visibility = 'hidden'; return; }
    rockEl.style.opacity = left > 1 ? 1 : left > 0.5 ? 0.6 : 0.3;
    paintFriend(rockEl, MF.ROCK, MF.rock(rock.a), rock.x, rock.y - lift, false);
  }

  // ---------------- the main loop ----------------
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
    if (M.stepPair >= 0) { tx += (M.stepPair ? 0.7 : -0.7); ty -= 0.4; }  // sways with each step
    if (run > 0.6) ty += Math.sin(t * 22) * 0.9;                       // and flutters
    if (M.hop > 0) ty += clamp(M.hopV * 0.008, -3, 0.8);
    if (M.spin || M.skate?.stage === 'spin') { tx += Math.cos(M.dir) * -3; ty -= 2; }
    const n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n;
    for (let i = 0; i < n; i++) {
      cloth.vx += ((tx - cloth.x) * 130 - cloth.vx * 9) * h; cloth.vy += ((ty - cloth.y) * 130 - cloth.vy * 11) * h;
      cloth.x = clamp(cloth.x + cloth.vx * h, -5, 5); cloth.y = clamp(cloth.y + cloth.vy * h, -3, 1);
    }
  }

  let last = now();
  // Go easy on the battery: full speed only for fast action, half speed for strolling,
  // and just a few frames a second while she sits or naps.
  let pace = 'full', fxDirty = true;
  function nextFrame() {
    const fast60 = M.drag || M.skate || dragging || nabbing || duck || rock?.stage === 'fall' || M.spin || M.hop > 0 || (M.moving > 0.05 && TIERS[M.tier].speed > 100);
    const some = M.moving > 0.02 || dist(M.x, M.y, M.tx, M.ty) > 4 || M.talking || particles.length || ice.length || Math.abs(cloth.vx) > 2 || (rock && rock.stage !== 'done') || !bubble.classList.contains('hidden');
    pace = fast60 ? 'full' : some ? 'stroll' : 'rest';
    if (pace === 'full') requestAnimationFrame(frame);
    else setTimeout(() => requestAnimationFrame(frame), pace === 'stroll' ? 24 : 110);
  }
  function frame() {
    const t = now();
    const dt = Math.min(pace === 'rest' ? 0.15 : 0.05, t - last); last = t;

    if (!sceneRunning && appeared && ready) runIdle(dt);   // not while she's still strolling in after a restart
    if (sceneRunning && nabbing) { nabbing = false; M.lockDir = null; }
    if (sceneRunning) M.spin = false;

    if (M.skate) updateSkate(t, dt);
    // ---- movement, Desktop Goose style ----
    // accelerate straight at the target, capped at the tier's speed; settle on arrival
    const tier = TIERS[M.tier];
    const dx = M.tx - M.x, dy = M.ty - M.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      M.vx += dx / d * tier.accel * dt; M.vy += dy / d * tier.accel * dt;
      const sp = Math.hypot(M.vx, M.vy), cap = Math.min(tier.speed, d * 6);
      if (sp > cap) { M.vx *= cap / sp; M.vy *= cap / sp; }
    } else {
      M.vx *= Math.pow(0.0001, dt); M.vy *= Math.pow(0.0001, dt);
    }
    M.x += M.vx * dt; M.y += M.vy * dt;
    const spd = Math.hypot(M.vx, M.vy);
    M.moving += ((spd > 12 ? 1 : 0) - M.moving) * Math.min(1, dt * 8);
    M.still = spd < 6 ? M.still + dt : 0;

    // heading: turn smoothly toward where she's going (the goose lerps 25% per tick)
    if (M.spin) M.dir += 11 * dt;
    else if (M.lockDir != null) M.dir = M.lockDir;
    else if (d > 6) {
      const want = Math.atan2(dy, dx);
      let diff = Math.atan2(Math.sin(want - M.dir), Math.cos(want - M.dir));
      M.dir += diff * (1 - Math.pow(0.75, dt * 120));
    }
    M.dir = Math.atan2(Math.sin(M.dir), Math.cos(M.dir));
    if (Math.abs(Math.cos(M.dir)) > 0.15) M.facing = Math.cos(M.dir) >= 0 ? 1 : -1;
    M.facingSmooth = M.facing;
    // stretch forward when running (the goose's neck)
    M.ext += (((tier.speed >= 200 && spd > 100) || M.drag ? 1 : 0) - M.ext) * (1 - Math.pow(0.925, dt * 120));

    if (M.skate) {      // skates glide: feet stay under her, pushing off with one back leg at a time
      resetFeet();
      if (M.skate.stage === 'glide') M.feet[Math.floor(t * 2.2) % 2 ? 2 : 3].lift = 2;
    } else solveFeet(t);
    swingCloth(t, dt);

    // hop physics
    if (M.hop > 0 || M.hopV > 0) {
      M.hopV -= 1500 * dt;
      M.hop += M.hopV * dt;
      if (M.hop <= 0) { M.hop = 0; M.hopV = 0; }
    }

    // blinking
    M.nextBlink -= dt;
    if (M.nextBlink <= 0) { M.blink = 1; M.nextBlink = rand(2.2, 5.5); if (Math.random() < 0.2) M.nextBlink = 0.25; }
    M.blink = Math.max(0, M.blink - dt * 7);
    M.happy = Math.max(0, M.happy - dt);

    // draw Margaret
    if (M.sleeping || t < (M.flopUntil || 0)) pose = 'sleep';
    else if (M.moving > 0.2 || M.drag || M.skate || rock?.stage === 'carry' || rock?.stage === 'look' || nabbing || M.spin) pose = 'walk';
    else if (M.still > 1.2 || M.talking) pose = 'sit';
    sc.setTransform(DPR, 0, 0, DPR, 0, 0);
    sc.imageSmoothingEnabled = false;
    sc.clearRect(0, 0, SPR_W, SPR_H);
    // shadow on the ground (shrinks while hopping)
    const shW = Math.round((pose === 'sleep' ? 13 : 11) * (1 - Math.min(0.5, M.hop / 80)));
    sc.fillStyle = 'rgba(40,20,10,0.16)';
    sc.fillRect(ORIGIN_X - shW * PS, ORIGIN_Y - 2 * PS, shW * 2 * PS, PS);
    sc.fillRect(ORIGIN_X - (shW - 2) * PS, ORIGIN_Y - PS, (shW - 2) * 2 * PS, PS);
    const hopPx = Math.round(M.hop / PS) * PS;
    const common = {
      blink: M.blink > 0.3 ? 1 : 0,
      talk: M.talking && Math.floor(t * 8) % 2 === 0 ? 1 : 0,
      happy: M.happy > 0 && !M.talking ? 1 : 0,
    };
    if (pose === 'walk') {
      if (!M.feet) resetFeet();
      const moving = M.stepPair >= 0;
      const r = MP.buildRig({
        ...common, skates: !!M.skate, tip: { x: cloth.x, y: cloth.y },
        fx: Math.cos(M.dir), fy: Math.sin(M.dir), ext: M.ext,
        feet: M.feet.map((f, i) => {
          const h = footHome(i);
          let ox = (f.x - h.x) / PS, oy = (f.y - h.y) / PS;
          const m = Math.hypot(ox, oy);
          if (m > 2.6) { ox *= 2.6 / m; oy *= 2.6 / m; }
          return { x: (h.x - M.x) / PS + ox, y: (h.y - M.y) / PS + oy, lift: f.lift };
        }),
        bob: moving ? 1 : 0,
        sway: Math.round(Math.sin(t * 1.4)),
        flap: M.moving > 0.35 ? 1 + (Math.floor(t * 6) % 2) : 0,
      });
      lastRig = r;
      const data = rigImg.data;
      data.fill(0);
      for (let i = 0; i < r.grid.length; i++) {
        const k = r.grid[i]; if (!k) continue;
        const c = palRGB[k];
        data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = 255;
      }
      rigCtx.putImageData(rigImg, 0, 0);
      sc.drawImage(rigCanvas, 0, HOP_ROOM * PS - hopPx, MP.GW * PS, MP.GH * PS);
    } else {
      const fr = { pose, ...common, tail: pose === 'sleep' ? 0 : Math.round(Math.sin(t * 1.4)), flap: 0, mirrored: M.facing < 0, tip: pose === 'sit' ? Math.round(clamp(cloth.x, -2, 2)) * M.facing : 0 };
      sc.save();
      if (M.facing < 0) { sc.translate(SPR_W, 0); sc.scale(-1, 1); }
      sc.drawImage(frameCanvas(fr), 0, HOP_ROOM * PS - hopPx, MP.GW * PS, MP.GH * PS);
      sc.restore();
    }
    sprite.style.transform = `translate(${Math.round(M.x - ORIGIN_X)}px, ${Math.round(M.y - ORIGIN_Y)}px)`;
    if (M.drag) pullItem();
    updateDuck(t, dt);
    updateRock(t, dt);
    sprite.style.visibility = appeared ? 'visible' : 'hidden';

    // effects
    const fxNow = particles.length > 0 || prints.length > 0 || ice.length > 0;
    if (fxNow || fxDirty) { fxc.setTransform(DPR, 0, 0, DPR, 0, 0); fxc.clearRect(0, 0, W, H); }
    fxDirty = fxNow;
    for (let i = ice.length - 1; i >= 0; i--) {
      const p = ice[i], age = t - p.born;
      if (age > 3.5) { ice.splice(i, 1); continue; }
      fxc.globalAlpha = age < 2 ? 0.8 : age < 2.8 ? 0.5 : 0.25;
      fxc.fillStyle = '#8cc4e6';
      fxc.fillRect(snap(p.x) - 2 * PS, snap(p.y), PS, PS);
      fxc.fillRect(snap(p.x) + 2 * PS, snap(p.y) - PS, PS, PS);
      fxc.globalAlpha = 1;
    }
    for (let i = prints.length - 1; i >= 0; i--) {
      const p = prints[i];
      const age = t - p.born;
      // fade out in steps, pixel style
      const alpha = age < 8 ? 0.7 : age < 8.5 ? 0.45 : age < 9 ? 0.2 : 0;
      if (alpha <= 0) { prints.splice(i, 1); continue; }
      drawPaw(fxc, p.x, p.y, alpha);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const age = t - p.born;
      if (age > p.life) { particles.splice(i, 1); continue; }
      const u = age / p.life;
      if (p.kind === 'spark') p.vy += 220 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'emote') p.vy *= Math.pow(0.4, dt); // drift up, then hang there
      fxc.globalAlpha = u < 0.65 ? 1 : u < 0.82 ? 0.6 : 0.3;
      const wx = p.wob ? Math.round(Math.sin(age * 3 + p.wob) * 1.5) * PS : 0;
      PF.drawTokens(fxc, p.tks, snap(p.x) + wx, snap(p.y), PS, INK, p.halo ? HALO : null);
      fxc.globalAlpha = 1;
    }

    placeBubble();
    updateIgnore();
    nextFrame();
  }

  // ---------------- story scenes ----------------
  const scenes = config.scenes || [];
  let sceneRunning = false;
  let token = { cancelled: false };
  let appeared = false;
  let state = await api.getState();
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
    M.tx = M.x; M.ty = M.y; M.vx = M.vy = 0; M.facing = M.facingSmooth = -side;
    M.dir = side < 0 ? 0 : Math.PI; resetFeet();
    appeared = true;
    const p = { x: side < 0 ? W * rand(0.22, 0.35) : W * rand(0.65, 0.78), y: M.y };
    await walkTo(p.x, p.y, 'walk', tok);
  }

  // ---- goose-style delivery: she backs onto the screen pulling the real thing by its edge ----
  function pullItem() {
    const g = M.drag, m = mouth();
    g.item.x = g.side < 0 ? m.x - g.w + 6 : m.x - 6;
    g.item.y = g.top + (m.y - g.baseY);
    g.el.style.left = g.item.x + 'px'; g.el.style.top = g.item.y + 'px';
    // it rocks a little with her steps
    g.el.style.setProperty('--rot', (M.stepPair === 0 ? 0.8 : M.stepPair === 1 ? -0.8 : 0) + 'deg');
  }
  function releaseDrag() {
    if (!M.drag) return;
    M.drag.el.style.setProperty('--rot', M.drag.item.rot + 'deg');
    M.drag = null; M.lockDir = null;
  }

  async function fetchAndDrop(item, tok) {
    // 1. find the clearest spot on screen, so windows don't cover each other
    const full = { id: Date.now() + '-' + Math.floor(Math.random() * 1e6), rot: 0, ...item, x: -9999, y: 0 };
    const taken = [...itemsLayer.querySelectorAll('.item:not(.closing)')].map((e) => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }));
    const el = addItem(full, false);
    await el.querySelector('img')?.decode().catch(() => {}); // need the photo's real size
    if (tok.cancelled) { el.remove(); return; }
    const w = el.offsetWidth, h = el.offsetHeight, need = w + 60 * SCALE + 30;
    const topFor = (yy) => clamp(yy - 10 * PS - h * 0.7, 20, Math.max(20, H - h - 10));
    let side = 1, x = 0, y = 0, best = Infinity;
    for (let i = 0; i < 60; i++) {
      const sd = i % 2 ? -offscreenSide() : offscreenSide();
      const cx = sd < 0 ? Math.max(W * rand(0.24, 0.48), need) : Math.min(W * rand(0.52, 0.76), W - need);
      const cy = i < 2 ? clamp(M.y, H * 0.4, H - 60) : rand(H * 0.3, H - 60);
      const l = sd < 0 ? cx - 26 - w : cx + 26, tp = topFor(cy);
      let cover = i < 2 ? 0 : 1;   // all else equal, stay near where she is
      for (const r of taken) cover += Math.max(0, Math.min(l + w + 12, r.x + r.w) - Math.max(l - 12, r.x)) * Math.max(0, Math.min(tp + h + 12, r.y + r.h) - Math.max(tp - 12, r.y));
      if (cover < best) { best = cover; side = sd; x = cx; y = cy; }
    }
    await walkTo(offscreenX(side), clamp(M.y, H * 0.35, H - 40), 'trot', tok, 20);
    if (tok.cancelled) { el.remove(); return; }
    // 2. rummage around off-screen for a moment
    await sleep(rand(1200, 2400) * (fast ? 0.5 : 1));
    if (tok.cancelled) { el.remove(); return; }
    // 3. grab the note/photo by its edge
    M.y = y; M.vx = M.vy = 0;
    M.dir = M.lockDir = side < 0 ? Math.PI : 0; // face the thing she's pulling, so she walks backwards
    resetFeet();
    const baseY = y - 10 * PS;
    M.drag = { item: full, el, w, side, baseY, top: topFor(y) };
    // 4. back onto the screen until all of it is visible
    await walkTo(x, y, 'walk', tok, 40);
    if (tok.cancelled) { releaseDrag(); return; }
    // 5. let go (unless it was already snatched or closed), then step clear of it
    if (M.drag?.item === full) {
      releaseDrag();
      items.push(full);
      saveItems();
      hop(180);
      M.happy = 1.5;
      await sleep(500);
    }
    await walkTo(clamp(M.x - side * 90, 60, W - 60), M.y + 10, 'walk', tok, 4);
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
        for (const l of lines) { if (tok.cancelled) break; await say(l, tok); }
        break;
      }
      case 'note': {
        const n = typeof v === 'object' ? v : { text: v };
        await fetchAndDrop({ type: 'note', text: fill(n.text), title: n.title ? fill(n.title) : '', from: n.from ? fill(n.from) : '' }, tok);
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
        for (let i = 0; i < n && !tok.cancelled; i++) { heart(headScreenX() + rand(-12, 12), headTopY()); await sleep(180); }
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
        for (let i = 0; i < (Number(v) || 1) && !tok.cancelled; i++) { hop(260); await sleep(520); }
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
    M.sleeping = false; nabbing = false; muddyUntil = 0; M.lockDir = null; M.spin = false; M.flopUntil = 0; M.skate = null;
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
        if (!ready || items.length || dragging) { closedAt = 0; return; }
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
  if (fast) window.__s = () => ({ cloth: [cloth.x.toFixed(1), cloth.y.toFixed(1)], pose, streak, totalClicks, talking: !bubble.classList.contains('hidden'), rock: rock && rock.stage, sceneRunning, ready, appeared, duck: duck && duck.stage, idleTask });   // test aid
  function doAntic(name, drop) {
    if (!appeared || sceneRunning || !ready || (name === 'duck' && duck)) return false;
    if (name === 'rock' && rock && rock.stage !== 'done') return false;
    nabbing = false; M.lockDir = null; M.spin = false; M.flopUntil = 0;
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
    if (M.drag) { M.drag.el.remove(); releaseDrag(); }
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

  // Test aid (MARGARET_DEMO=1 with test-story): cycle through every emote and effect.
  if (demo) {
    const all = [].concat(mischief.cursor_lines || [], mischief.paw_print_lines || [], antics.zoomies_lines || [], antics.tail_chase_lines || [], antics.trip_lines || []);
    let k = 0;
    setInterval(() => {
      emote(all[k++ % all.length]);
      if (k % 3 === 0) { heart(headScreenX(), headTopY()); heart(headScreenX() + 10, headTopY()); }
      if (k % 4 === 0) sparkle(M.x, headTopY() + 20, 6);
      if (k % 5 === 0) zzz(headScreenX(), headTopY());
      muddyUntil = now() + 5;
    }, 1300);
  }

  // ---------------- start ----------------
  for (const it of state.items) { items.push(it); addItem(it, false); }
  requestAnimationFrame(frame);
  setInterval(storyTick, 1000);

  if ((state.nextScene || 0) > 0) {
    // already met her: just stroll back in and keep her company
    await enter(token);
    startIdle('wander');
  }
  ready = true;
})();
