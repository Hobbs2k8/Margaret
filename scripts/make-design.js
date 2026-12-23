// Exports the design files in design/ straight from the game's own drawing code,
// plus the sample photo. Plain Node, no dependencies: npm run design
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const src = (f) => require(path.join(__dirname, '..', 'src', f));
const MP = src('pixel.js'), PF = src('pixfont.js'), MF = src('friends.js');
const out = path.join(__dirname, '..', 'design');
fs.mkdirSync(out, { recursive: true });
const PAL = MP.palette(), INK = '#3a2028', HALO = '#fff8ec', CREAM = '#faf3e6';

// ---------- a tiny canvas ----------
const rgb = (c) => {
  if (c.startsWith('rgba')) return c.match(/[\d.]+/g).map(Number);
  const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
};
function canvas(w, h, bg = CREAM) {
  const px = new Uint8Array(w * h * 3), b = rgb(bg);
  for (let i = 0; i < w * h; i++) px.set(b.slice(0, 3), i * 3);
  const cv = {
    w, h, px, fillStyle: '#000000',
    fillRect(x, y, rw, rh) {
      const [r, g, bl, a = 1] = rgb(cv.fillStyle);
      x = Math.round(x); y = Math.round(y);
      for (let j = Math.max(0, y); j < Math.min(h, y + rh); j++) for (let i = Math.max(0, x); i < Math.min(w, x + rw); i++) {
        const k = (j * w + i) * 3;
        [r, g, bl].forEach((v, c) => { px[k + c] = px[k + c] * (1 - a) + v * a; });
      }
    },
    rect(x, y, rw, rh, c) { cv.fillStyle = c; cv.fillRect(x, y, rw, rh); },
    grid(g, gw, pal, x, y, flip) {
      g.forEach((c, i) => {
        if (c) cv.rect(x + (flip ? gw - 1 - (i % gw) : i % gw), y + Math.floor(i / gw), 1, 1, pal[c]);
      });
    },
    text(s, x, y, { u = 1, color = INK, halo = null, center = false } = {}) {
      const t = PF.tokens(s);
      PF.drawTokens(cv, t, Math.round(center ? x - PF.width(t) * u / 2 : x), y, u, color, halo);
    },
  };
  // PixelFont's bubble draws from 0,0; give it a moved copy of this canvas
  cv.at = (ox, oy) => ({ set fillStyle(v) {
    cv.fillStyle = v;
  }, get fillStyle() {
    return cv.fillStyle;
  }, fillRect: (x, y, a, b2) => cv.fillRect(x + ox, y + oy, a, b2) });
  return cv;
}
function scaled(cv, s) {
  const o = { w: cv.w * s, h: cv.h * s, px: new Uint8Array(cv.w * cv.h * s * s * 3) };
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const k = (Math.floor(y / s) * cv.w + Math.floor(x / s)) * 3, q = (y * o.w + x) * 3;
    o.px[q] = cv.px[k];
    o.px[q + 1] = cv.px[k + 1];
    o.px[q + 2] = cv.px[k + 2];
  }
  return o;
}

// ---------- PNG ----------
function png(file, cv, s = 1) {
  const c = scaled(cv, s);
  const T = Array.from({ length: 256 }, (_, n) => {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    return v >>> 0;
  });
  const crc = (b) => {
    let v = 0xffffffff;
    for (const x of b) v = T[(v ^ x) & 255] ^ (v >>> 8);
    return (v ^ 0xffffffff) >>> 0;
  };
  const chunk = (t, d) => {
    const l = Buffer.alloc(4), e = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]);
    l.writeUInt32BE(d.length);
    e.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, e]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(c.w, 0);
  ih.writeUInt32BE(c.h, 4);
  ih[8] = 8;
  ih[9] = 2;
  const raw = Buffer.alloc((c.w * 3 + 1) * c.h);
  for (let y = 0; y < c.h; y++) Buffer.from(c.px.buffer, y * c.w * 3, c.w * 3).copy(raw, y * (c.w * 3 + 1) + 1);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
  console.log('wrote', path.relative(process.cwd(), file));
}

// ---------- animated GIF ----------
function lzw(idx, bits) {
  const bytes = []; let acc = 0, nb = 0;
  const clear = 1 << bits, end = clear + 1; let size = bits + 1, next = end + 1, dict = new Map();
  const put = (code) => {
    acc |= code << nb;
    nb += size;
    while (nb >= 8) {
      bytes.push(acc & 255);
      acc >>>= 8;
      nb -= 8;
    }
  };
  put(clear); let cur = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const key = cur * 256 + idx[i];
    if (dict.has(key)) {
      cur = dict.get(key); continue;
    }
    put(cur);
    if (next < 4096) {
      dict.set(key, next);
      if (next === 1 << size && size < 12) size++;
      next++;
    } else {
      put(clear);
      dict = new Map();
      size = bits + 1;
      next = end + 1;
    }
    cur = idx[i];
  }
  put(cur);
  put(end);
  if (nb) bytes.push(acc & 255);
  const o = [bits];
  for (let i = 0; i < bytes.length; i += 255) {
    const b = bytes.slice(i, i + 255); o.push(b.length, ...b);
  }
  o.push(0);
  return Buffer.from(o);
}
function gif(name, frames, s, ms) {
  const colors = new Map();
  const idx = frames.map((f) => {
    const c = scaled(f, s), a = new Uint8Array(c.w * c.h);
    for (let i = 0; i < a.length; i++) {
      const k = c.px[i * 3] << 16 | c.px[i * 3 + 1] << 8 | c.px[i * 3 + 2];
      if (!colors.has(k)) colors.set(k, colors.size);
      a[i] = colors.get(k);
    }
    return a;
  });
  if (colors.size > 256) throw new Error(name + ': too many colours');
  const bits = Math.max(2, Math.ceil(Math.log2(colors.size))), w = frames[0].w * s, h = frames[0].h * s, le = (n) => [n & 255, n >> 8];
  const table = Buffer.alloc(3 << bits);
  [...colors.keys()].forEach((k, i) => table.set([k >> 16, k >> 8 & 255, k & 255], i * 3));
  const parts = [Buffer.from('GIF89a'), Buffer.from([...le(w), ...le(h), 0xf0 | bits - 1, 0, 0]), table, Buffer.from([0x21, 0xff, 11]), Buffer.from('NETSCAPE2.0'), Buffer.from([3, 1, 0, 0, 0])];
  for (const a of idx) parts.push(Buffer.from([0x21, 0xf9, 4, 4, ...le(Math.round(ms / 10)), 0, 0, 0x2c, 0, 0, 0, 0, ...le(w), ...le(h), 0]), lzw(a, bits));
  parts.push(Buffer.from([0x3b]));
  fs.writeFileSync(path.join(out, name), Buffer.concat(parts)); console.log('wrote design/' + name);
}

// ---------- posing Margaret ----------
function rig(deg, o = {}) {
  const a = deg * Math.PI / 180, fx = Math.cos(a), fy = Math.sin(a);
  const feet = [[4, 2.6, 0], [4, -2.6, 1], [-4, -2.6, 0], [-4, 2.6, 1]].map(([f, q, pair]) => {
    const ph = (o.phase ?? 0) + pair * Math.PI, st = o.phase == null ? 0 : 2.4 * Math.cos(ph);
    return { x: fx * (f + st) - fy * q, y: (fy * (f + st) + fx * q) * 0.5, lift: o.phase == null ? 0 : Math.max(0, -Math.sin(ph)) * 1.6 };
  });
  return MP.buildRig({ fx, fy, feet, ...o }).grid;
}
const put = (cv, g, x, y) => {
  cv.rect(x - 11, y - 2, 22, 1, '#dfd3c2'); cv.grid(g, MP.GW, PAL, x - MP.OX, y - MP.OY);
};
const duckAt = (cv, x, y, o, flip) => cv.grid(MF.duck(o), MF.DUCK.W, MF.PAL, x - (flip ? MF.DUCK.W - MF.DUCK.ox : MF.DUCK.ox), y - MF.DUCK.oy, flip);
const loop = (n, w, h, bg, draw) => Array.from({ length: n }, (_, i) => {
  const cv = canvas(w, h, bg);
  draw(cv, i, i / n);
  return cv;
});
const TAU = Math.PI * 2;
const ground = (cv, y, shift, c = '#e6dac6') => {
  for (let x = -24; x < cv.w; x += 24) {
    const o = ((x - shift) % cv.w + cv.w) % cv.w;
    cv.rect(o, y, 5, 1, c);
    cv.rect(o + 11, y + 3, 3, 1, c);
  }
};

// banner: the duck chases her past her own name
gif('banner.gif', loop(72, 220, 74, CREAM, (cv, i) => {
  cv.text('MARGARET', 110, 8, { u: 3, center: true, color: '#c4581f' });
  ground(cv, 71, 0);
  const x = -40 + i * 5;
  put(cv, rig(0, { ext: 1, phase: i * 1.5, tip: { x: -4 + Math.sin(i) * 0.7, y: -2 + Math.cos(i * 1.7) * 0.6 } }), x, 68);
  duckAt(cv, x - 48, 68, { step: Math.floor(i / 2) % 2, honk: i % 18 < 6 });
  if (i % 18 < 9) cv.text('HONK', x - 50, 33 - Math.floor(i % 18 / 3), { center: true, halo: HALO });
  if (i % 24 > 12) cv.text('!!!', x + 8, 26, { center: true, halo: HALO });
}), 4, 60);

const W = 84, H = 56, Y = 48;
gif('walk.gif', loop(24, W, H, CREAM, (cv, i, u) => {
  ground(cv, 51, i * 1);
  put(cv, rig(0, { phase: u * TAU * 2, tip: { x: -1 + Math.sin(u * TAU * 2), y: -0.3 }, bob: i % 6 < 3 ? 1 : 0, blink: i > 21 ? 1 : 0 }), 42, Y);
}), 4, 70);
gif('delivery.gif', loop(24, W, H, CREAM, (cv, i, u) => {   // walking backwards, pulling a note in
  ground(cv, 51, -i * 1);
  cv.rect(37, 13, 46, 33, '#c9c1b8');
  cv.rect(38, 14, 44, 31, '#ffffff');
  cv.rect(38, 14, 44, 7, '#ececec');
  cv.rect(40, 16, 3, 3, '#ff5f57'); cv.text('hi.txt', 47, 14, { color: '#77706a' });
  cv.rect(50, 26, 26, 1, '#999999');
  cv.rect(50, 30, 20, 1, '#999999');
  cv.rect(50, 34, 24, 1, '#999999');
  cv.text('♥', 66, 36);
  put(cv, rig(0, { ext: 1, phase: -u * TAU * 2, tip: { x: 1.2, y: 0 } }), 24, Y);
}), 4, 70);
gif('duck.gif', loop(24, W, H, CREAM, (cv, i, u) => {
  ground(cv, 51, i * 4);
  put(cv, rig(0, { ext: 1, phase: u * TAU * 4, tip: { x: -4 + Math.sin(i * 2) * 0.6, y: -2 } }), 58, Y);
  duckAt(cv, 17, Y, { step: Math.floor(i / 2) % 2, honk: i < 8 });
  if (i < 12) cv.text('HONK', 20, 14 - Math.floor(i / 4), { center: true, halo: HALO });
}), 4, 60);
gif('rock.gif', loop(24, W, H, CREAM, (cv, i, u) => {
  ground(cv, 51, i * 1);
  put(cv, rig(0, { phase: u * TAU * 2, tip: { x: -1 + Math.sin(u * TAU * 2), y: -0.3 } }), 34, Y);
  cv.grid(MF.rock(u * TAU), MF.ROCK.W, MF.PAL, 50 - MF.ROCK.ox + 1, Y - MF.ROCK.oy + 1);
  if (i > 8) cv.text('my rock ♥', 42, 8 - Math.floor((i - 8) / 6), { center: true, halo: HALO });
}), 4, 70);
const spot = (u) => ({ x: 42 + Math.cos(u * TAU) * 22, y: 43 + Math.sin(u * TAU) * 8 });
gif('skate.gif', loop(40, W, 60, '#e4f1fa', (cv, i, u) => {
  for (let k = 26; k > 0; k--) {
    const p = spot(u - k / 60);
    cv.rect(p.x - 2, p.y + 3, 1, 1, '#9fcbe6');
    cv.rect(p.x + 2, p.y + 2, 1, 1, '#9fcbe6');
  }
  const p = spot(u), dx = -Math.sin(u * TAU) * 22, dy = Math.cos(u * TAU) * 16;
  cv.grid(rig(Math.atan2(dy, dx) * 180 / Math.PI, { skates: true, happy: 1, tip: { x: -dx / 9, y: -0.6 } }), MP.GW, PAL, Math.round(p.x) - MP.OX, Math.round(p.y) + 3 - MP.OY);
}), 4, 60);
gif('nap.gif', loop(30, W, H, CREAM, (cv, i) => {
  cv.rect(30, Y - 2, 26, 1, '#dfd3c2');
  cv.grid(MP.build({ pose: 'sleep' }), MP.GW, PAL, 42 - MP.OX, Y - MP.OY);
  ['z', 'Z', 'z'].forEach((z, k) => {
    const a = (i + k * 10) % 30;
    if (a < 24) cv.text(z, 32 + a * 0.5 + Math.round(Math.sin(a / 4)), 24 - a * 0.8, { halo: HALO });
  });
}), 4, 90);

// ---------- still sheets ----------
{
  const poses = [
    ['sit', MP.build({ pose: 'sit' })], ['happy', MP.build({ pose: 'sit', happy: 1 })], ['talk', MP.build({ pose: 'sit', talk: 1 })], ['blink', MP.build({ pose: 'sit', blink: 1 })], ['nap', MP.build({ pose: 'sleep' })],
    ['right', rig(0)], ['front right', rig(45)], ['front', rig(90)], ['front left', rig(135)], ['left', rig(180)],
    ['back left', rig(225)], ['back', rig(270)], ['back right', rig(315)], ['run', rig(0, { ext: 1, tip: { x: -4, y: -2 } })], ['skate', rig(20, { skates: true, happy: 1 })],
  ];
  const cw = 64, ch = 54, cv = canvas(cw * 5, ch * 3);
  poses.forEach(([n, g], k) => {
    const x = (k % 5) * cw, y = Math.floor(k / 5) * ch;
    put(cv, g, x + 32, y + 40);
    cv.text(n, x + 32, y + 43, { center: true, color: '#9a8878' });
  });
  png(path.join(out, 'margaret-poses.png'), cv, 4);
}
{
  const cv = canvas(220, 44);
  [{ step: 0 }, { step: 1 }, { still: true }, { still: true, honk: true }].forEach((o, i) => duckAt(cv, 18 + i * 34, 34, o));
  [0, 1.2, 2.4].forEach((a, i) => cv.grid(MF.rock(a), MF.ROCK.W, MF.PAL, 146 + i * 22, 22));
  png(path.join(out, 'duck-and-rock.png'), cv, 4);
}
{
  const cv = canvas(230, 124);
  cv.text('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 8, 6);
  cv.text('abcdefghijklmnopqrstuvwxyz', 8, 18);
  cv.text('0123456789 .,!?\'":;-_=+*/()<>^~@#&%', 8, 30);
  ['>:3', 'x_x', '@_@', '^w^', '=3', '♥', '♪', '✦', '🐾', '✉'].forEach((e, i) => cv.text(e, 10 + i * 22, 46, { halo: HALO }));
  const lines = PF.wrap('do you have any snacks? asking for a friend. the friend is me.', 120);
  PF.drawBubble(cv.at(20, 64), lines, 1, 40);
  put(cv, MP.build({ pose: 'sit' }), 190, 118);
  png(path.join(out, 'pixel-font.png'), cv, 4);
}
{
  const sw = [['fur', PAL.r], ['fur shade', PAL.R], ['highlight', PAL.l], ['tail rings', PAL.T], ['legs', PAL.d], ['cream', PAL.w], ['bandana', PAL.k], ['letter', PAL.n], ['outline', PAL.o], ['blush', PAL.p], ['skates', PAL.b], ['beak', MF.PAL.y], ['rock', MF.PAL.g], ['heart', '#ff6b8a'], ['sparkle', '#ffd36b']];
  const cv = canvas(5 * 62 + 8, 3 * 42 + 6);
  sw.forEach(([n, c], i) => {
    const x = 8 + (i % 5) * 62, y = 6 + Math.floor(i / 5) * 42;
    cv.rect(x, y, 54, 18, INK);
    cv.rect(x + 1, y + 1, 52, 16, c);
    cv.text(n, x, y + 19);
    cv.text(c, x, y + 28, { color: '#9a8878' });
  });
  png(path.join(out, 'palette.png'), cv, 3);
}
{ // the sample story's photo
  const cv = canvas(100, 75, '#9fd8f0');
  cv.rect(76, 8, 12, 12, '#ffe08a');
  cv.rect(74, 11, 16, 6, '#ffe08a');
  cv.rect(79, 6, 6, 16, '#ffe08a');
  cv.rect(12, 12, 18, 4, '#ffffff'); cv.rect(16, 9, 9, 4, '#ffffff');
  cv.rect(0, 38, 100, 14, '#4aa3c7');
  for (let x = 3; x < 100; x += 13) cv.rect(x, 42 + (x % 3) * 3, 6, 1, '#bfe6f5');
  cv.rect(0, 52, 100, 23, '#f0d9a2');
  cv.grid(MP.build({ pose: 'sit', happy: 1 }), MP.GW, PAL, 12, 34);
  duckAt(cv, 76, 69, { still: true }, true);
  png(path.join(__dirname, '..', 'story.example', 'photos', 'beach.png'), cv, 10);
}
