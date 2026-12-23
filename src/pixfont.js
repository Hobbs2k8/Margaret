// A tiny hand-drawn 5x8 pixel font (plus a few picture glyphs) so Margaret's
// speech and little emotes match her pixel-art look.
// Each glyph: 8 rows, 5 columns; '#' = pixel. Rows 0-6 sit on the line, row 7 is for descenders.

(function (root) {
  const G = {
    A: '.###. #...# #...# ##### #...# #...# #...#',
    B: '####. #...# #...# ####. #...# #...# ####.',
    C: '.###. #...# #.... #.... #.... #...# .###.',
    D: '####. #...# #...# #...# #...# #...# ####.',
    E: '##### #.... #.... ####. #.... #.... #####',
    F: '##### #.... #.... ####. #.... #.... #....',
    G: '.###. #...# #.... #.### #...# #...# .####',
    H: '#...# #...# #...# ##### #...# #...# #...#',
    I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
    J: '..### ...#. ...#. ...#. #..#. #..#. .##..',
    K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    L: '#.... #.... #.... #.... #.... #.... #####',
    M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    N: '#...# ##..# #.#.# #..## #...# #...# #...#',
    O: '.###. #...# #...# #...# #...# #...# .###.',
    P: '####. #...# #...# ####. #.... #.... #....',
    Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
    R: '####. #...# #...# ####. #.#.. #..#. #...#',
    S: '.#### #.... #.... .###. ....# ....# ####.',
    T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    U: '#...# #...# #...# #...# #...# #...# .###.',
    V: '#...# #...# #...# #...# #...# .#.#. ..#..',
    W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
    X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
    Z: '##### ....# ...#. ..#.. .#... #.... #####',
    a: '..... ..... .###. ....# .#### #...# .####',
    b: '#.... #.... ####. #...# #...# #...# ####.',
    c: '..... ..... .###. #.... #.... #.... .###.',
    d: '....# ....# .#### #...# #...# #...# .####',
    e: '..... ..... .###. #...# ##### #.... .###.',
    f: '..##. .#... ###.. .#... .#... .#... .#...',
    g: '..... ..... .#### #...# #...# .#### ....# .###.',
    h: '#.... #.... ####. #...# #...# #...# #...#',
    i: '..#.. ..... .##.. ..#.. ..#.. ..#.. .###.',
    j: '...#. ..... ..##. ...#. ...#. ...#. #..#. .##..',
    k: '#.... #.... #..#. #.#.. ##... #.#.. #..#.',
    l: '.##.. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
    m: '..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#',
    n: '..... ..... ####. #...# #...# #...# #...#',
    o: '..... ..... .###. #...# #...# #...# .###.',
    p: '..... ..... ####. #...# #...# ####. #.... #....',
    q: '..... ..... .#### #...# #...# .#### ....# ....#',
    r: '..... ..... #.##. ##..# #.... #.... #....',
    s: '..... ..... .#### #.... .###. ....# ####.',
    t: '.#... .#... ###.. .#... .#... .#..# ..##.',
    u: '..... ..... #...# #...# #...# #...# .####',
    v: '..... ..... #...# #...# #...# .#.#. ..#..',
    w: '..... ..... #...# #...# #.#.# #.#.# .#.#.',
    x: '..... ..... #...# .#.#. ..#.. .#.#. #...#',
    y: '..... ..... #...# #...# #...# .#### ....# .###.',
    z: '..... ..... ##### ...#. ..#.. .#... #####',
    0: '.###. #...# #..## #.#.# ##..# #...# .###.',
    1: '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
    2: '.###. #...# ....# ...#. ..#.. .#... #####',
    3: '####. ....# ....# .###. ....# ....# ####.',
    4: '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
    5: '##### #.... ####. ....# ....# #...# .###.',
    6: '.###. #.... #.... ####. #...# #...# .###.',
    7: '##### ....# ...#. ..#.. .#... .#... .#...',
    8: '.###. #...# #...# .###. #...# #...# .###.',
    9: '.###. #...# #...# .#### ....# ....# .###.',
    '.': '..... ..... ..... ..... ..... ..... ..#..',
    ',': '..... ..... ..... ..... ..... ..#.. ..#.. .#...',
    '!': '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..',
    '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
    "'": '..#.. ..#.. ..... ..... ..... ..... .....',
    '"': '.#.#. .#.#. ..... ..... ..... ..... .....',
    ':': '..... ..... ..... ..#.. ..... ..... ..#..',
    ';': '..... ..... ..... ..#.. ..... ..... ..#.. .#...',
    '-': '..... ..... ..... ..... .###. ..... .....',
    '_': '..... ..... ..... ..... ..... ..... ..... #####',
    '=': '..... ..... ..... ##### ..... ##### .....',
    '+': '..... ..... ..#.. ..#.. ##### ..#.. ..#..',
    '*': '..... ..#.. #.#.# .###. #.#.# ..#.. .....',
    '/': '....# ....# ...#. ..#.. .#... #.... #....',
    '\\': '#.... #.... .#... ..#.. ...#. ....# ....#',
    '(': '...#. ..#.. .#... .#... .#... ..#.. ...#.',
    ')': '.#... ..#.. ...#. ...#. ...#. ..#.. .#...',
    '[': '.###. .#... .#... .#... .#... .#... .###.',
    ']': '.###. ...#. ...#. ...#. ...#. ...#. .###.',
    '<': '..... ...#. ..#.. .#... ..#.. ...#. .....',
    '>': '..... .#... ..#.. ...#. ..#.. .#... .....',
    '^': '..#.. .#.#. #...# ..... ..... ..... .....',
    '~': '..... ..... ..... .##.# #..#. ..... .....',
    '@': '.###. #...# #.### #.#.# #.### #.... .###.',
    '#': '.#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.',
    '&': '.##.. #..#. #.#.. .#... #.#.# #..#. .##.#',
    '%': '##..# ##.#. ...#. ..#.. .#... .#.## #..##',
    '$': '..#.. .#### #.#.. .###. ..#.# ####. ..#..',
    '|': '..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    // picture glyphs (with their own colours)
    '♥': { rows: '..... .#.#. ##### ##### .###. ..#.. .....', color: '#ff6b8a' },
    '♪': { rows: '..##. ..#.# ..#.. ..#.. .##.. ###.. .#...', color: null },
    '✦': { rows: '..... ..#.. ..#.. ##.## ..#.. ..#.. .....', color: '#ffd36b' },
    '🐾': { rows: '..... .#.#. #.#.# ..... .###. ##### .###.', color: '#8a5a3a' },
    '✉': { rows: '..... ##### ##.## #.#.# #...# ##### .....', color: null },
  };

  // emoji in story text → a pixel glyph (or nothing)
  const ALIAS = {
    '💕': '♥', '❤': '♥', '❤️': '♥', '💖': '♥', '💗': '♥', '😍': '♥', '🥰': '♥',
    '🎂': '✦', '🎉': '✦', '✨': '✦', '⭐': '✦', '🌟': '✦',
    '🐾': '🐾', '📬': '✉', '💌': '✉', '✉️': '✉', '🎵': '♪', '🎶': '♪',
    '…': '...', '’': "'", '‘': "'", '“': '"', '”': '"', '—': '-', '–': '-',
  };

  const cache = {};
  function glyph(ch) {
    if (cache[ch] !== undefined) return cache[ch];
    let def = G[ch];
    if (!def) {
      cache[ch] = null; return null;
    }
    let color = null;
    if (typeof def === 'object') {
      color = def.color; def = def.rows;
    }
    const rows = def.split(' ');
    while (rows.length < 8) rows.push('.....');
    // trim empty columns so letters are proportionally spaced
    let l = 5, r = -1;
    rows.forEach((row) => {
      for (let x = 0; x < 5; x++) if (row[x] === '#') {
        l = Math.min(l, x); r = Math.max(r, x);
      }
    });
    const px = [];
    rows.forEach((row, y) => {
      for (let x = l; x <= r; x++) if (row[x] === '#') px.push([x - l, y]);
    });
    cache[ch] = { w: r - l + 1, px, color };
    return cache[ch];
  }

  // Turn arbitrary text into a list of glyph tokens (handles emoji aliases, drops unknowns).
  function tokens(text) {
    const out = [];
    for (const ch of Array.from(String(text).replace(/\uFE0F/g, ''))) {
      const a = ALIAS[ch] || ALIAS[ch + '\uFE0F'];
      const s = a !== undefined ? a : ch;
      for (const c of Array.from(s)) {
        if (c === ' ' || c === '\n') out.push(c);
        else if (glyph(c)) out.push(c);
      }
    }
    // tidy doubled spaces left behind by dropped emoji
    const tidy = [];
    for (const t of out) {
      const before = tidy[tidy.length - 1];
      const extra = t === ' ' && (!tidy.length || before === ' ' || before === '\n');
      if (!extra) tidy.push(t);
    }
    while (tidy.length && tidy[tidy.length - 1] === ' ') tidy.pop();
    return tidy;
  }

  const SPACE = 3, GAP = 1, LINE = 10;
  function width(tks) {
    let w = 0;
    tks.forEach((t, i) => {
      w += t === ' ' ? SPACE : glyph(t).w;
      if (i < tks.length - 1) w += GAP;
    });
    return w;
  }

  // Word-wrap into lines no wider than maxW font pixels.
  function wrap(text, maxW) {
    const tks = tokens(text);
    const lines = [];
    let line = [], word = [];
    const flushWord = () => {
      if (!word.length) return;
      const tryLine = line.length ? line.concat([' '], word) : word.slice();
      if (width(tryLine) <= maxW || !line.length) line = tryLine;
      else { lines.push(line); line = word.slice(); }
      word = [];
    };
    for (const t of tks) {
      if (t === ' ') flushWord();
      else if (t === '\n') {
        flushWord();
        lines.push(line);
        line = [];
      }
      else word.push(t);
    }
    flushWord();
    if (line.length) lines.push(line);
    return lines;
  }

  // Draw a line of tokens. (x, y) = top-left in screen px; u = screen px per font pixel.
  function drawTokens(ctx, tks, x, y, u, color, outlineColor) {
    const passes = outlineColor ? [[-1, 0], [1, 0], [0, -1], [0, 1], null] : [null];
    for (const off of passes) {
      let cx = x;
      for (const t of tks) {
        if (t === ' ') {
          cx += (SPACE + GAP) * u; continue;
        }
        const g = glyph(t);
        ctx.fillStyle = off ? outlineColor : (g.color || color);
        const [dx, dy] = off || [0, 0];
        for (const [px, py] of g.px) ctx.fillRect(cx + (px + dx) * u, y + (py + dy) * u, u, u);
        cx += (g.w + GAP) * u;
      }
    }
  }

  // ---------- pixel speech bubble ----------
  // Sizes are in font pixels; multiply by u for screen px.
  const PAD = 4, TAIL_H = 4;
  function bubbleSize(lines) {
    const tw = Math.max(8, ...lines.map(width));
    const th = lines.length * LINE - 2;
    return { w: tw + PAD * 2 + 2, h: th + PAD * 2 + 2, tw, th };
  }
  // tailX: where the tail points, in font px from the bubble's left edge.
  function drawBubble(ctx, lines, u, tailX, opts = {}) {
    const ink = opts.ink || '#3a2028', paper = opts.paper || '#fff8ec', shadow = opts.shadow || 'rgba(58,32,40,0.28)';
    const { w, h } = bubbleSize(opts.sizeLines || lines);
    const R = (x, y, ww, hh, c) => {
      ctx.fillStyle = c; ctx.fillRect(x * u, y * u, ww * u, hh * u);
    };
    // hard pixel drop shadow
    R(2, 2, w - 1, h - 1, shadow);
    // border with notched corners, then paper
    R(1, 0, w - 2, h, ink); R(0, 1, w, h - 2, ink);
    R(1, 1, w - 2, h - 2, paper);
    R(1, 1, 1, 1, ink);
    R(w - 2, 1, 1, 1, ink);
    R(1, h - 2, 1, 1, ink);
    R(w - 2, h - 2, 1, 1, ink);
    // stepped tail
    const tx = Math.max(4, Math.min(w - 7, Math.round(tailX) - 2));
    R(tx + 1, h - 1, 3, 1, paper);
    R(tx, h - 1, 1, 1, ink); R(tx + 4, h - 1, 1, 1, ink);
    R(tx, h, 1, 1, ink);
    R(tx + 1, h, 2, 1, paper);
    R(tx + 3, h, 1, 1, ink);
    R(tx, h + 1, 1, 1, ink);
    R(tx + 1, h + 1, 1, 1, paper);
    R(tx + 2, h + 1, 1, 1, ink);
    R(tx, h + 2, 2, 1, ink);
    R(tx + 4, h, 1, 1, shadow);
    R(tx + 3, h + 1, 1, 1, shadow);
    R(tx + 2, h + 2, 1, 1, shadow);
    // text
    lines.forEach((ln, i) => drawTokens(ctx, ln, (1 + PAD) * u, (1 + PAD + i * LINE) * u, u, ink, null));
    return { w: w + 1, h: h + TAIL_H };
  }

  root.PixelFont = { tokens, width, wrap, drawTokens, LINE, glyph, bubbleSize, drawBubble, TAIL_H };
  if (typeof module !== 'undefined') module.exports = root.PixelFont;
})(typeof window !== 'undefined' ? window : globalThis);
