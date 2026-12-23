// Preview the pixel font, bubble and emotes: node scripts/preview-font.js out.png
const path = require('path'), fs = require('fs'), zlib = require('zlib');
const PF = require(path.join(__dirname, '..', 'src', 'pixfont.js'));
const W = 900, H = 520, img = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) img.set([236, 240, 245, 255], i * 4);
const parse = (c) => { if (c.startsWith('rgba')) { const m = c.match(/[\d.]+/g).map(Number); return m; } const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]; };
function ctxAt(ox, oy) {
  return { fillStyle: '#000', fillRect(x, y, w, h) {
    const [r, g, b, a = 1] = parse(this.fillStyle);
    for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) {
      const X = ox + i, Y = oy + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const k = (Y * W + X) * 4; img[k] = img[k] * (1 - a) + r * a; img[k + 1] = img[k + 1] * (1 - a) + g * a; img[k + 2] = img[k + 2] * (1 - a) + b * a;
    } } };
}
const u = 2;
PF.drawBubble(ctxAt(10, 10), PF.wrap("Oh! Hi there!! 👋 You must be Sam. I've heard SO much about you.", 110), u, 30);
PF.drawBubble(ctxAt(300, 10), PF.wrap("HAPPY BIRTHDAY, Sam!! 🎂 I love you 💕 🐾 📬", 110), u, 60);
PF.drawBubble(ctxAt(600, 10), PF.wrap("do you have any snacks? asking for a friend. the friend is me.", 110), u, 20);
PF.drawTokens(ctxAt(10, 200), PF.tokens('ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789'), 0, 0, u, '#3a2028');
PF.drawTokens(ctxAt(10, 230), PF.tokens('abcdefghijklmnopqrstuvwxyz .,!?\'":;-_=+*/\\()[]<>^~@#&%$|'), 0, 0, u, '#3a2028');
const emotes = ['>:3', 'x_x', '!!!', '@_@', '?', 'nyoom', '♥', 'zZz', '!?', '^w^', 'oof', '...', '=3', '*squish*', '✦'];
emotes.forEach((e, i) => PF.drawTokens(ctxAt(20 + (i % 8) * 105, 290 + Math.floor(i / 8) * 50), PF.tokens(e), 0, 0, 2, '#3a2028', '#fff8ec'));
PF.drawTokens(ctxAt(20, 420), PF.tokens('Happy birthday, Sam 🐾'), 0, 0, 2, '#3a2028');
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
const raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) img.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('ok');
