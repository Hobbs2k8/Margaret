// The duck and the rock: small original pixel sprites, same scale and outline as Margaret.
// Works in the app (window.MargaretFriends) and in Node (for previews).
(function (root) {
  const PAL = {
    o: '#3a2028', w: '#fffaf0', s: '#ddd2cc', y: '#f5a142', Y: '#d9782c', e: '#2a1a1e',
    g: '#a8a3a6', G: '#7f7a80', l: '#cbc7c9',
  };
  const DUCK = { W: 26, H: 26, ox: 11, oy: 25 };   // ox, oy = the ground point between the feet
  const BODY = [
    '..............ooooo.......',
    '.............owwwwwo......',
    '.............owwwewo......',
    '.............owwwwwo......',
    '.............owwwwwo......',
    '.............owwwwwo......',
    '..............owwwo.......',
    '..............owwwo.......',
    '..............owwwo.......',
    '..............owwwo.......',
    '.oo..........owwwwo.......',
    '.owoo.oooooooowwwwo.......',
    '.owwwowwwwwwwwwwwwo.......',
    '..owwwwwwwwwwwwwwwo.......',
    '..owwwwoooooowwwwwo.......',
    '...owwwowwwwwowwwwo.......',
    '...owwwwosssowwwwo........',
    '....owwwwooowwwwso........',
    '....osswwwwwwwsso.........',
    '.....oossssssoo...........',
    '.......oooooo.............',
  ];
  // step: 0 or 1 (which foot is up), still: both down, honk: beak open
  function duck({ step = 0, still = false, honk = false } = {}) {
    const g = new Array(DUCK.W * DUCK.H).fill(null);
    const set = (x, y, c) => {
      if (x >= 0 && y >= 0 && x < DUCK.W && y < DUCK.H) g[y * DUCK.W + x] = c;
    };
    const foot = (x, up, c) => {
      const bottom = 24 - (up ? 2 : 0);
      for (let y = 20; y <= bottom; y++) set(x, y, c);
      for (let i = 0; i < 4; i++) set(x + i, bottom, c);
    };
    if (still) {
      foot(8, false, 'Y'); foot(11, false, 'y');
    }
    else if (step === 0) {
      foot(6, true, 'Y'); foot(12, false, 'y');
    }
    else { foot(11, false, 'Y'); foot(7, true, 'y'); }
    const bob = !still && step === 1 ? 1 : 0;
    BODY.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== '.') set(x, y + bob, c);
    }));
    const beak = honk
      ? ['ooooo.', 'yyyyyo', 'yoooo.', 'yyyo..', 'ooo...']
      : ['ooo...', 'yyyoo.', 'YYYYYo', 'ooooo.'];
    beak.forEach((row, j) => [...row].forEach((c, i) => {
      if (c !== '.') set(19 + i, 2 + j + bob, c);
    }));
    return g;
  }

  const ROCK = { W: 14, H: 12, ox: 7, oy: 11 };
  function rock(angle = 0) {
    const g = new Array(ROCK.W * ROCK.H).fill(null);
    const cx = 7, cy = 6.2, ca = Math.cos(-angle), sa = Math.sin(-angle);
    const inside = (x, y) => {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const a = Math.atan2(dx * sa + dy * ca, dx * ca - dy * sa);
      return Math.hypot(dx, dy) < 4.6 + 0.5 * Math.cos(2 * a) + 0.25 * Math.cos(3 * a + 1);  // slightly lumpy
    };
    for (let y = 0; y < ROCK.H; y++) for (let x = 0; x < ROCK.W; x++) {
      if (inside(x, y)) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const rx = dx * ca - dy * sa, ry = dx * sa + dy * ca;   // speckles turn with the rock
        let c = dy > 1.8 ? 'G' : dx + dy < -4 ? 'l' : 'g';
        if (Math.hypot(rx - 2, ry + 1) < 0.9 || Math.hypot(rx + 2, ry - 1.4) < 0.9) c = 'G';
        g[y * ROCK.W + x] = c;
      } else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) g[y * ROCK.W + x] = 'o';
    }
    return g;
  }
  root.MargaretFriends = { PAL, DUCK, ROCK, duck, rock };
  if (typeof module !== 'undefined') module.exports = root.MargaretFriends;
})(typeof window !== 'undefined' ? window : globalThis);
