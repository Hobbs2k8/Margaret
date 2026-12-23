// Renders Margaret's pixel frames into a PNG contact sheet: node scripts/preview-pixel.js out.png
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const MP = require(path.join(__dirname, '..', 'src', 'pixel.js'));

const rig = (deg, extra = {}) => {
  const a = deg * Math.PI / 180, fx = Math.cos(a), fy = Math.sin(a);
  const pv = { x: -fy, y: fx * 0.5 }, fv = { x: fx, y: fy * 0.5 };
  const feet = [[3.5, 2.2], [3.5, -2.2], [-3.5, -2.2], [-3.5, 2.2]].map(([f, p]) => ({ x: fv.x * f + pv.x * p, y: fv.y * f + pv.y * p }));
  return { rig: true, fx, fy, feet, ...extra };
};
const frames = [
  rig(0), rig(45), rig(90), rig(135), rig(180), rig(225), rig(270), rig(315), rig(0, { ext: 1, carry: 1 }), rig(90, { talk: 1 }),
  { pose: 'sit' }, { pose: 'sit', blink: 1 }, { pose: 'sit', talk: 1 }, { pose: 'sit', happy: 1 },
  { pose: 'walk', step: 0 }, { pose: 'walk', step: 1 }, { pose: 'walk', step: 2 }, { pose: 'walk', step: 3, carry: 1 },
  { pose: 'sleep' }, { pose: 'sit', carry: 1, flap: 2, tail: 1 },
];
const S = Number(process.argv[3]) || 6;
const cols = 5, pad = 2;
const cw = (MP.GW + pad) * S, ch = (MP.GH + pad) * S;
const W = cw * cols, H = ch * Math.ceil(frames.length / cols);
const img = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) img.set([250, 246, 240, 255], i * 4);
const pal = MP.palette();
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

frames.forEach((f, k) => {
  const g = f.rig ? MP.buildRig(f).grid : MP.build(f);
  const bx = (k % cols) * cw + S, by = Math.floor(k / cols) * ch + S;
  for (let y = 0; y < MP.GH; y++) for (let x = 0; x < MP.GW; x++) {
    const c = g[y * MP.GW + x];
    if (!c) continue;
    const [r, gg, b] = rgb(pal[c]);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) img.set([r, gg, b, 255], ((by + y * S + j) * W + bx + x * S + i) * 4);
  }
});

function png(w, h, rgba) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
fs.writeFileSync(process.argv[2] || 'preview.png', png(W, H, img));
console.log('wrote', process.argv[2] || 'preview.png');
