// Margaret as pixel art. Each frame is built on a small grid out of simple shapes,
// every body part gets its own dark outline, then the grid is drawn scaled up with
// crisp pixels. Works in the app (window.MargaretPixel) and in Node (for previews).

(function (root) {
  const GW = 44, GH = 36;       // grid size
  const OX = 22, OY = 35;       // ground point (between the feet) in grid coords

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, t, toward = '#000000') {
    const a = hexToRgb(hex), b = hexToRgb(toward);
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function palette(fur = '#e0782f', letters = '#a81c30') {
    return {
      o: '#3a2028',                  // outline
      r: fur,                        // fur
      R: shade(fur, 0.22, '#5a1a10'),// fur shadow
      T: shade(fur, 0.5, '#4a1208'), // tail rings
      l: shade(fur, 0.35, '#ffe0b0'),// fur highlight
      w: '#fbead2',                  // cream face markings
      d: '#6a3024',                  // legs / belly
      D: '#4c2019',                  // far legs
      e: '#2a1a1e',                  // eyes, nose
      x: '#ffffff',                  // eye shine
      p: '#f29a92',                  // blush
      m: '#9a3236',                  // open mouth
      k: '#ffffff',                  // bandana
      K: '#d5d3e2',                  // bandana shadow
      n: letters,                    // bandana lettering
      E: '#fff6e6',                  // envelope
      h: '#e04a5f',                  // heart seal
      b: '#7fb9dc',                  // skate blades
    };
  }

  // ---------- tiny raster helpers ----------
  function layer() { return new Array(GW * GH).fill(null); }
  function set(L, x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    L[y * GW + x] = c;
  }
  function get(L, x, y) {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return null;
    return L[y * GW + x];
  }
  function ell(L, cx, cy, rx, ry, c, onlyOver) {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++)
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1 && (!onlyOver || get(L, x, y))) set(L, x, y, c);
      }
  }
  function rect(L, x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(L, x + i, y + j, c);
  }
  // outline every empty pixel that touches this part (4 directions)
  function outline(L) {
    const out = L.slice();
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (L[y * GW + x]) continue;
      if (get(L, x - 1, y) || get(L, x + 1, y) || get(L, x, y - 1) || get(L, x, y + 1)) out[y * GW + x] = 'o';
    }
    return out;
  }
  // 1px highlight along the top edge, shadow along the bottom edge
  function shadeEdges(L, base, hi, lo) {
    const out = L.slice();
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (L[y * GW + x] !== base) continue;
      if (hi && !get(L, x, y - 1)) out[y * GW + x] = hi;
      else if (lo && !get(L, x, y + 1)) out[y * GW + x] = lo;
    }
    return out;
  }
  function stamp(dst, src) {
    for (let i = 0; i < dst.length; i++) if (src[i]) dst[i] = src[i];
  }

  function quad(a, c, b, u) {
    return {
      x: (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * c.x + u * u * b.x,
      y: (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * c.y + u * u * b.y,
    };
  }
  function tail(base, ctrl, tip, r0, r1, n = 12) {
    const L = layer();
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const u = i / 39;
      const p = quad(base, ctrl, tip, u);
      pts.push({ ...p, u, r: r0 + (r1 - r0) * u });
      ell(L, p.x, p.y, p.r || r0 + (r1 - r0) * u, r0 + (r1 - r0) * u, 'r');
    }
    // colour each pixel by how far along the tail it is: rings, with a dark tip
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (!get(L, x, y)) continue;
      let best = 0, bd = 1e9;
      for (const p of pts) { const d = (p.x - x - 0.5) ** 2 + (p.y - y - 0.5) ** 2 - p.r * p.r * 0.2; if (d < bd) { bd = d; best = p.u; } }
      let c = (Math.floor(best * 6.5) % 2) ? 'T' : 'r';
      if (best > 0.9) c = 'T';
      set(L, x, y, c);
    }
    return outline(shadeEdges(L, 'r', 'l', null));
  }

  // ---------- the head (shared by every pose) ----------
  function head(hx, hy, f) {
    const L = layer();
    // ears
    for (const ex of [hx - 5.5, hx + 5.5]) {
      ell(L, ex, hy - 5.2, 2.6, 3.0, 'w');
      ell(L, ex, hy - 4.6, 1.3, 1.9, 'd');
    }
    // head shape
    ell(L, hx, hy, 8.2, 6.6, 'r');
    let H = shadeEdges(L, 'r', 'l', 'R');
    if (f.back) return outline(H);
    hx += Math.round(f.faceDx || 0);
    const headPx = H.slice();
    const set = (L, x, y, c) => { x = Math.round(x); y = Math.round(y); if (get(headPx, x, y)) L[y * GW + x] = c; };
    // markings (painted only over the head)
    ell(H, hx - 5.6, hy + 2.6, 2.8, 2.4, 'w', true);   // cheeks
    ell(H, hx + 5.6, hy + 2.6, 2.8, 2.4, 'w', true);
    ell(H, hx, hy + 3.4, 3.2, 2.2, 'w', true);          // muzzle
    set(H, hx - 4, hy - 3, 'w'); set(H, hx - 3, hy - 3, 'w');  // brows
    set(H, hx + 2, hy - 3, 'w'); set(H, hx + 3, hy - 3, 'w');
    // eyes
    const L1 = hx - 4, R1 = hx + 2, ey = hy - 1;
    if (f.sleep || f.blink) {
      for (const x of [L1, R1]) { set(H, x, ey + 1, 'e'); set(H, x + 1, ey + 1, 'e'); }
    } else if (f.happy) {
      for (const x of [L1, R1]) { set(H, x - 0, ey + 1, 'e'); set(H, x + 0.6, ey, 'e'); set(H, x + 1, ey, 'e'); set(H, x + 2, ey + 1, 'e'); }
    } else {
      for (const x of [L1, R1]) {
        set(H, x, ey, 'e'); set(H, x + 1, ey, 'e'); set(H, x, ey + 1, 'e'); set(H, x + 1, ey + 1, 'e');
      }
    }
    // blush
    set(H, hx - 6, hy + 2, 'p'); set(H, hx + 6, hy + 2, 'p');
    // nose & mouth
    set(H, hx - 1, hy + 2, 'e'); set(H, hx, hy + 2, 'e');
    if (f.talk) { set(H, hx - 1, hy + 4, 'm'); set(H, hx, hy + 4, 'm'); }
    else if (!f.sleep) { set(H, hx - 1, hy + 4, 'e'); set(H, hx, hy + 4, 'e'); }
    return outline(H);
  }

  // Her white bandana, as a piece of cloth: two corners held at the neck (l, r) and a
  // loose tip (c) that swings. The red S stands in for the full "STANFORD", which
  // doesn't fit at this size.
  function bandana(l, r, c, { at = null, mirrored = false, bulge = 1.4 } = {}) {
    const L = layer();
    const poly = [];
    const edge = (p, q, side) => {      // slightly rounded, like cloth with some weight in it
      const m = { x: (p.x + q.x) / 2 + side * bulge, y: (p.y + q.y) / 2 + bulge * 0.8 };
      for (let i = 0; i < 8; i++) poly.push(quad(p, m, q, i / 8));
    };
    edge(l, c, -1); edge(c, r, 1);
    poly.push(r);
    const inside = (px, py) => {
      let hit = false;
      for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) {
        const a = poly[i], b = poly[k];
        if ((a.y > py) !== (b.y > py) && px < (b.x - a.x) * (py - a.y) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (inside(x + 0.5, y + 0.5)) set(L, x, y, 'k');
    // soft shadow along the lower right hem
    const S = L.slice();
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (get(L, x, y) && !get(L, x + 1, y + 1) && !get(L, x + 1, y)) S[y * GW + x] = 'K';
    if (at) ['.nn', 'n..', '.n.', '..n', 'nn.'].forEach((row, y) => [...row].forEach((ch, x) => {
      const X = Math.round(at.x) + (mirrored ? 1 - x : x - 1), Y = Math.round(at.y) - 2 + y;
      if (ch === 'n' && get(S, X, Y)) set(S, X, Y, 'n');
    }));
    return outline(S);
  }

  function envelope(x, y) {
    const L = layer();
    rect(L, x, y, 7, 5, 'E');
    set(L, x + 1, y + 1, 'o'); set(L, x + 2, y + 2, 'o'); set(L, x + 4, y + 2, 'o'); set(L, x + 5, y + 1, 'o');
    set(L, x + 3, y + 3, 'h');
    return outline(L);
  }

  // ---------- poses ----------
  // f: { pose: 'walk'|'sit'|'sleep', step: 0..3, blink, talk, happy, carry, tail: -1..1, flap: 0..2 }
  function build(f) {
    const G = layer();
    const sway = Math.round(f.tail || 0);

    if (f.pose === 'sleep') {
      const body = layer();
      ell(body, 24, 29.5, 11.5, 5.6, 'r');
      stamp(G, outline(shadeEdges(body, 'r', 'l', 'R')));
      stamp(G, bandana({ x: 15, y: 22.5 }, { x: 24, y: 24 }, { x: 21.5, y: 32 }));
      stamp(G, head(13, 27.5, { sleep: true }));
      stamp(G, tail({ x: 34, y: 31 }, { x: 30, y: 36 }, { x: 14, y: 33.5 }, 3.4, 3.0, 12));
      return G;
    }

    if (f.pose === 'sit') {
      // tail behind, sweeping up the back
      stamp(G, tail({ x: 17, y: 30 }, { x: 4 + sway, y: 33 }, { x: 6 + sway, y: 18 }, 3.6, 3.2, 12));
      // body
      const body = layer();
      ell(body, 22, 25.6, 7.6, 8.2, 'r');
      ell(body, 23, 27, 4.2, 5.4, 'R', true);           // chest
      stamp(G, outline(shadeEdges(body, 'r', 'l', null)));
      // front legs
      const legs = layer();
      rect(legs, 19, 26, 3, 8, 'd');
      rect(legs, 24, 26, 3, 8, 'd');
      stamp(G, outline(legs));
      // back foot peeking out
      const foot = layer();
      rect(foot, 13, 32, 4, 2, 'D');
      stamp(G, outline(foot));
      const tx = f.tip || 0;   // still settling after she stops
      stamp(G, bandana({ x: 16, y: 17 }, { x: 28, y: 17 }, { x: 22 + tx, y: 28.5 - Math.abs(tx) * 0.4 }, { at: { x: 22 + tx * 0.3, y: 22.4 }, mirrored: f.mirrored, bulge: 2 }));
      stamp(G, head(22, 11.5, f));
      if (f.carry) stamp(G, envelope(19, 21));
      return G;
    }

    // walk (also used standing still mid-trip)
    const st = f.step || 0;
    const swing = [[2, 0], [0, 1], [-2, 0], [0, 1]][st % 4];     // [dx, lift] for the near-front/far-back pair
    const swing2 = [[-2, 0], [0, 1], [2, 0], [0, 1]][st % 4];
    const bob = st % 2;

    stamp(G, tail({ x: 13, y: 22 - bob }, { x: 2 + sway, y: 22 - bob }, { x: 4 + sway, y: 9 }, 3.8, 3.2, 12));
    // far legs
    const far = layer();
    rect(far, 15 + swing2[0], 25, 3, 9 - swing2[1], 'D');
    rect(far, 28 + swing[0], 25, 3, 9 - swing[1], 'D');
    stamp(G, outline(far));
    // body
    const body = layer();
    ell(body, 21, 23 - bob, 11, 6.4, 'r');
    for (let x = 10; x < 33; x++) for (let y = 26 - bob; y < 31; y++) if (get(body, x, y)) set(body, x, y, 'd');
    stamp(G, outline(shadeEdges(body, 'r', 'l', null)));
    // near legs
    const near = layer();
    rect(near, 13 + swing[0], 26, 3, 8 - swing[1], 'd');
    rect(near, 26 + swing2[0], 26, 3, 8 - swing2[1], 'd');
    stamp(G, outline(near));
    stamp(G, bandana({ x: 20, y: 17 }, { x: 32, y: 18 }, { x: 27, y: 29 }));
    stamp(G, head(31, 13 - bob, f));
    if (f.carry) stamp(G, envelope(34, 16 - bob));
    return G;
  }

  // ---------- goose-style rig: walking in any direction ----------
  // Like Desktop Goose, the body is laid out along the direction she's heading
  // (seen from slightly above), and each foot is planted on the ground and steps
  // on its own. r: { fx, fy: heading unit vector, ext: 0..1 (stretching forward
  // when running), feet: [{x, y, lift}] grid offsets from the ground point, bob,
  // sway, blink, talk, happy, carry }
  function capsule(L, ax, ay, bx, by, r, c, ry = 1) {
    const minX = Math.floor(Math.min(ax, bx) - r - 1), maxX = Math.ceil(Math.max(ax, bx) + r + 1);
    const minY = Math.floor(Math.min(ay, by) - r - 1), maxY = Math.ceil(Math.max(ay, by) + r + 1);
    const vx = bx - ax, vy = by - ay, vv = vx * vx + vy * vy || 1;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / vv));
      const dx = px - (ax + vx * t), dy = (py - (ay + vy * t)) / ry;
      if (dx * dx + dy * dy <= r * r) set(L, x, y, c);
    }
  }

  function buildRig(r) {
    const G = layer();
    const fx = r.fx, fy = r.fy;
    const fv = { x: fx, y: fy * 0.5 };          // forward, squashed for the 3/4 view
    const pv = { x: -fy, y: fx * 0.5 };         // sideways
    const ext = r.ext || 0;
    const bob = r.bob || 0;
    const body = { x: OX, y: OY - 8.4 - bob };
    const away = fy < -0.35;                    // walking up the screen: we see her back

    // legs + feet (far side first)
    const hips = [
      { x: body.x + fv.x * 4 + pv.x * 2.6, y: body.y + fv.y * 4 + pv.y * 2.6 + 3 },
      { x: body.x + fv.x * 4 - pv.x * 2.6, y: body.y + fv.y * 4 - pv.y * 2.6 + 3 },
      { x: body.x - fv.x * 4 - pv.x * 2.6, y: body.y - fv.y * 4 - pv.y * 2.6 + 3 },
      { x: body.x - fv.x * 4 + pv.x * 2.6, y: body.y - fv.y * 4 + pv.y * 2.6 + 3 },
    ];
    const legs = hips.map((h, i) => ({ h, f: { x: OX + r.feet[i].x, y: OY - 1 + r.feet[i].y - (r.feet[i].lift || 0) } }));
    const order = legs.slice().sort((a, b) => a.f.y - b.f.y);
    const farLegs = layer(), nearLegs = layer();
    order.forEach((lg, i) => {
      const L = i < 2 ? farLegs : nearLegs;
      const c = i < 2 ? 'D' : 'd';
      capsule(L, lg.h.x, lg.h.y, lg.f.x, lg.f.y, 1.6, c);
      ell(L, lg.f.x, lg.f.y, 1.7, 1.1, c);
      if (r.skates) for (let k = -2; k <= 2; k++) set(L, lg.f.x + k, Math.min(GH - 1, Math.round(lg.f.y + 1)), 'b');   // little blades
    });

    // body
    const B = layer();
    capsule(B, body.x + fv.x * 5, body.y + fv.y * 5, body.x - fv.x * 5, body.y - fv.y * 5, 6.2, 'r', 0.9);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (get(B, x, y) && y > body.y + 3.5) set(B, x, y, 'R');
    const bodyL = outline(shadeEdges(B, 'r', 'l', null));

    // tail: out the back, curling up
    const sway = r.sway || 0;
    const tb = { x: body.x - fv.x * 6, y: body.y - fv.y * 6 - 1 };
    const tailL = tail(tb,
      { x: tb.x - fv.x * 9, y: tb.y - fv.y * 9 + 1 },
      { x: tb.x - fv.x * 7 + pv.x * (5 * Math.abs(fy) + 3 * sway), y: tb.y - fv.y * 7 - 9 * (1 - 0.65 * Math.max(0, -fy)) + pv.y * 3 * sway },
      3.6, 3.1, 12);

    // head at the front, lower and further forward when she runs
    const hc = { x: body.x + fv.x * (6.5 + 3 * ext), y: body.y + fv.y * (6.5 + 3 * ext) - (8.5 - 3.5 * ext) };
    const headL = head(hc.x, hc.y, { ...r, faceDx: fx * 2.4, back: away });
    // The bandana is tied around her neck, so its shape depends on which way she's facing:
    // side on it runs from the top of her shoulders to her throat, head on it hangs over
    // her chest, and from behind you only see the part around her neck.
    const sg = fx >= 0 ? 1 : -1, ws = fx * fx, wo = 1 - ws, tip = r.tip || { x: 0, y: 0 };
    const mix = (sx, sy, front, back) => {
      const o = fy >= 0 ? front : back;
      return { x: body.x + sx * ws + o[0] * wo, y: body.y + sy * ws + o[1] * wo };
    };
    const wither = [-3.5 * sg, -6.2], throat = [(9 + 2 * ext) * sg, -2 + 2 * ext];
    const lc = mix(...(sg > 0 ? wither : throat), [-6, -0.5], [-6, -6.5]);
    const rc = mix(...(sg > 0 ? throat : wither), [6, -0.5], [6, -6.5]);
    const cc = mix(4 * sg, 6.3, [0, 7.4], [0, -1.5]);
    cc.x += tip.x; cc.y += tip.y;
    const mid = mix((3 - 3.3 * ext) * sg, 1.2 - 1.6 * ext, [0, 3.6], [0, 0]);
    const bandanaL = bandana(lc, rc, cc, { at: away || ext * ws > 0.45 ? null : { x: mid.x + tip.x * 0.25, y: mid.y + tip.y * 0.25 }, bulge: 1.4 + 0.8 * wo });
    const mouth = { x: hc.x + fx * 4, y: hc.y + 4 };
    const envL = r.carry ? envelope(Math.round(mouth.x - 3), Math.round(mouth.y)) : null;

    stamp(G, farLegs);
    if (away) {
      if (envL) stamp(G, envL);
      stamp(G, bodyL); stamp(G, nearLegs); stamp(G, bandanaL); stamp(G, headL); stamp(G, tailL);
    } else {
      stamp(G, tailL); stamp(G, bodyL); stamp(G, nearLegs);
      stamp(G, bandanaL); stamp(G, headL);
      if (envL) stamp(G, envL);
    }
    return { grid: G, mouth: { x: mouth.x - OX, y: OY - mouth.y }, headTop: OY - (hc.y - 11), headX: hc.x - OX };
  }

  // Where things are, relative to the ground point, in grid pixels (facing right).
  const anchors = {
    walk: { headTop: 31, headX: 9, mouth: { x: 14, y: 16 } },
    sit: { headTop: 33, headX: 0, mouth: { x: 0, y: 14 } },
    sleep: { headTop: 16, headX: -9, mouth: { x: -9, y: 6 } },
  };

  root.MargaretPixel = { GW, GH, OX, OY, palette, build, buildRig, anchors };
  if (typeof module !== 'undefined') module.exports = root.MargaretPixel;
})(typeof window !== 'undefined' ? window : globalThis);
