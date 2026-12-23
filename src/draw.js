// Paints everything that moves: Margaret herself, then the hearts, emotes and prints.

const HOP_ROOM = 14; // art pixels of headroom for hopping
const SPR_W = MP.GW * PS, SPR_H = (MP.GH + HOP_ROOM) * PS;
const ORIGIN_X = MP.OX * PS, ORIGIN_Y = (MP.OY + 1 + HOP_ROOM) * PS;
sprite.width = SPR_W * DPR;
sprite.height = SPR_H * DPR;
sprite.style.width = SPR_W + 'px';
sprite.style.height = SPR_H + 'px';

let pose = 'walk';
let lastRig = null;      // anchors from the most recent walking frame

// where her head is, for the speech bubble and emotes
function anchor() {
  if (pose === 'walk' && lastRig) return { headTop: lastRig.headTop, headX: lastRig.headX };
  const a = MP.anchors[pose];
  return { headTop: a.headTop, headX: a.headX * M.facing };
}
function headTopY() { return M.y - anchor().headTop * PS - M.hop; }
function headScreenX() { return M.x + anchor().headX * PS; }

const palRGB = {};
for (const k in P) {
  const n = parseInt(P[k].slice(1), 16);
  palRGB[k] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// A small canvas holding one pixel of art per real pixel; it gets scaled up when drawn.
function artCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = MP.GW;
  canvas.height = MP.GH;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx, img: ctx.createImageData(MP.GW, MP.GH) };
}
function paintGrid(art, grid) {
  const data = art.img.data;
  data.fill(0);
  grid.forEach((k, i) => {
    if (k) data.set([...palRGB[k], 255], i * 4);
  });
  art.ctx.putImageData(art.img, 0, 0);
}

// Sitting and sleeping frames repeat a lot, so they're built once and kept.
const frameCache = new Map();
function frameCanvas(f) {
  const key = JSON.stringify(f);
  if (!frameCache.has(key)) {
    const art = artCanvas();
    paintGrid(art, MP.build(f));
    if (frameCache.size > 300) frameCache.clear();
    frameCache.set(key, art.canvas);
  }
  return frameCache.get(key);
}
const rigArt = artCanvas();

function choosePose(t) {
  const upright = M.moving > 0.2 || M.drag || M.skate || nabbing || M.spin;
  const busyWithRock = rock?.stage === 'carry' || rock?.stage === 'look';
  if (M.sleeping || t < (M.flopUntil || 0)) pose = 'sleep';
  else if (upright || busyWithRock) pose = 'walk';
  else if (M.still > 1.2 || M.talking) pose = 'sit';
}

// feet as grid offsets from the ground point, never stretched too far from her body
function rigFeet() {
  return M.feet.map((f, i) => {
    const h = footHome(i);
    let ox = (f.x - h.x) / PS, oy = (f.y - h.y) / PS;
    const m = Math.hypot(ox, oy);
    if (m > 2.6) {
      ox *= 2.6 / m;
      oy *= 2.6 / m;
    }
    return { x: (h.x - M.x) / PS + ox, y: (h.y - M.y) / PS + oy, lift: f.lift };
  });
}

function drawShadow() {   // shrinks while hopping
  const half = Math.round((pose === 'sleep' ? 13 : 11) * (1 - Math.min(0.5, M.hop / 80)));
  sc.fillStyle = 'rgba(40,20,10,0.16)';
  sc.fillRect(ORIGIN_X - half * PS, ORIGIN_Y - 2 * PS, half * 2 * PS, PS);
  sc.fillRect(ORIGIN_X - (half - 2) * PS, ORIGIN_Y - PS, (half - 2) * 2 * PS, PS);
}

function drawMargaret(t) {
  choosePose(t);
  sc.setTransform(DPR, 0, 0, DPR, 0, 0);
  sc.imageSmoothingEnabled = false;
  sc.clearRect(0, 0, SPR_W, SPR_H);
  drawShadow();

  const top = HOP_ROOM * PS - Math.round(M.hop / PS) * PS;
  const sway = Math.round(Math.sin(t * 1.4));
  const face = {
    blink: M.blink > 0.3 ? 1 : 0,
    talk: M.talking && Math.floor(t * 8) % 2 === 0 ? 1 : 0,
    happy: M.happy > 0 && !M.talking ? 1 : 0,
  };
  if (pose === 'walk') {
    if (!M.feet) resetFeet();
    lastRig = MP.buildRig({
      ...face,
      fx: Math.cos(M.dir),
      fy: Math.sin(M.dir),
      ext: M.ext,
      feet: rigFeet(),
      bob: M.stepPair >= 0 ? 1 : 0,
      sway,
      skates: !!M.skate,
      tip: { x: cloth.x, y: cloth.y },
    });
    paintGrid(rigArt, lastRig.grid);
    sc.drawImage(rigArt.canvas, 0, top, MP.GW * PS, MP.GH * PS);
  } else {
    const flipped = M.facing < 0;
    const still = {
      pose,
      ...face,
      tail: pose === 'sleep' ? 0 : sway,
      mirrored: flipped,
      tip: pose === 'sit' ? Math.round(clamp(cloth.x, -2, 2)) * M.facing : 0,
    };
    sc.save();
    if (flipped) {
      sc.translate(SPR_W, 0);
      sc.scale(-1, 1);
    }
    sc.drawImage(frameCanvas(still), 0, top, MP.GW * PS, MP.GH * PS);
    sc.restore();
  }
  sprite.style.transform = `translate(${Math.round(M.x - ORIGIN_X)}px, ${Math.round(M.y - ORIGIN_Y)}px)`;
}

// Draws each thing in a list and drops the ones that are finished.
function drawAll(list, draw) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (draw(list[i]) === false) list.splice(i, 1);
  }
}

let fxDirty = true;
function drawEffects(t, dt) {
  const busy = particles.length > 0 || prints.length > 0 || ice.length > 0;
  if (busy || fxDirty) {
    fxc.setTransform(DPR, 0, 0, DPR, 0, 0);
    fxc.clearRect(0, 0, W, H);
  }
  fxDirty = busy;

  // everything fades in steps, pixel style
  drawAll(ice, (p) => {
    const age = t - p.born;
    if (age > 3.5) return false;
    fxc.globalAlpha = age < 2 ? 0.8 : age < 2.8 ? 0.5 : 0.25;
    fxc.fillStyle = '#8cc4e6';
    fxc.fillRect(snap(p.x) - 2 * PS, snap(p.y), PS, PS);
    fxc.fillRect(snap(p.x) + 2 * PS, snap(p.y) - PS, PS, PS);
    fxc.globalAlpha = 1;
  });
  drawAll(prints, (p) => {
    const age = t - p.born;
    if (age >= 9) return false;
    drawPaw(fxc, p.x, p.y, age < 8 ? 0.7 : age < 8.5 ? 0.45 : 0.2);
  });
  drawAll(particles, (p) => {
    const age = t - p.born;
    if (age > p.life) return false;
    const u = age / p.life;
    if (p.kind === 'spark') p.vy += 220 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'emote') p.vy *= Math.pow(0.4, dt); // drift up, then hang there
    fxc.globalAlpha = u < 0.65 ? 1 : u < 0.82 ? 0.6 : 0.3;
    const wobble = p.wob ? Math.round(Math.sin(age * 3 + p.wob) * 1.5) * PS : 0;
    PF.drawTokens(fxc, p.tks, snap(p.x) + wobble, snap(p.y), PS, INK, p.halo ? HALO : null);
    fxc.globalAlpha = 1;
  });
}
