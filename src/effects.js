// Hearts, sparkles, floating emotes, muddy paw prints and skate marks.

const particles = [];
const prints = [];
const ice = [];     // the scratches her skates leave, fading out

function float(tks, x, y, extra) {
  particles.push({ tks, x, y, vx: 0, vy: 0, born: now(), life: 2.4, wob: 0, halo: true, ...extra });
}
function heart(x, y) {
  float(['♥'], x, y, { vx: rand(-10, 10), vy: rand(-45, -30), wob: rand(0, 6) });
}
function sparkle(x, y, n = 10) {
  for (let i = 0; i < Math.min(n, 8); i++) {
    const a = rand(0, Math.PI * 2), speed = rand(50, 120);
    float(['✦'], x, y, {
      kind: 'spark',
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 40,
      life: rand(0.5, 0.8),
      halo: false,
    });
  }
}
function zzz(x, y) {
  const z = PF.tokens(Math.random() < 0.5 ? 'z' : 'Z');
  float(z, x, y, { vx: rand(6, 12), vy: -16, life: 2.6, wob: rand(0, 6) });
}
// a little ASCII emote that floats up from her head (or from a given spot) and fades
function emote(text, life = 2.2, at = { x: headScreenX(), y: headTopY() }) {
  const tks = PF.tokens(fill(text));
  if (!tks.length) return;
  const w = PF.width(tks) * PS;
  float(tks, at.x - w / 2, at.y - 10 * PS, { kind: 'emote', vy: -14, life });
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
