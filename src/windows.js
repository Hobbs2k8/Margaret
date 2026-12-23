// The notes and photos she brings: plain little windows you can drag around and close.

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
    if (M.drag?.item === item) {
      releaseDrag(); emote('!?');
    }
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

// Goose-style delivery: she backs onto the screen pulling the real thing by its edge.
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
  const id = Date.now() + '-' + Math.floor(Math.random() * 1e6);
  const full = { id, rot: 0, ...item, x: -9999, y: 0 };
  const open = [...itemsLayer.querySelectorAll('.item:not(.closing)')];
  const taken = open.map((e) => ({
    x: e.offsetLeft,
    y: e.offsetTop,
    w: e.offsetWidth,
    h: e.offsetHeight,
  }));
  const el = addItem(full, false);
  await el.querySelector('img')?.decode().catch(() => {}); // need the photo's real size
  if (tok.cancelled) {
    el.remove(); return;
  }
  const w = el.offsetWidth, h = el.offsetHeight, need = w + 60 * SCALE + 30;
  const topFor = (yy) => clamp(yy - 10 * PS - h * 0.7, 20, Math.max(20, H - h - 10));
  let side = 1, x = 0, y = 0, best = Infinity;
  for (let i = 0; i < 60; i++) {
    const sd = i % 2 ? -offscreenSide() : offscreenSide();
    const cx = sd < 0 ? Math.max(W * rand(0.24, 0.48), need) : Math.min(W * rand(0.52, 0.76), W - need);
    const cy = i < 2 ? clamp(M.y, H * 0.4, H - 60) : rand(H * 0.3, H - 60);
    const l = sd < 0 ? cx - 26 - w : cx + 26, tp = topFor(cy);
    let cover = i < 2 ? 0 : 1;   // all else equal, stay near where she is
    for (const r of taken) {
      const overX = Math.min(l + w + 12, r.x + r.w) - Math.max(l - 12, r.x);
      const overY = Math.min(tp + h + 12, r.y + r.h) - Math.max(tp - 12, r.y);
      cover += Math.max(0, overX) * Math.max(0, overY);
    }
    if (cover < best) {
      best = cover;
      side = sd;
      x = cx;
      y = cy;
    }
  }
  await walkTo(offscreenX(side), clamp(M.y, H * 0.35, H - 40), 'trot', tok, 20);
  if (tok.cancelled) {
    el.remove(); return;
  }
  // 2. rummage around off-screen for a moment
  await sleep(rand(1200, 2400) * (fast ? 0.5 : 1));
  if (tok.cancelled) {
    el.remove(); return;
  }
  // 3. grab the note/photo by its edge
  M.y = y; M.vx = M.vy = 0;
  M.dir = M.lockDir = side < 0 ? Math.PI : 0; // face the thing she's pulling, so she walks backwards
  resetFeet();
  const baseY = y - 10 * PS;
  M.drag = { item: full, el, w, side, baseY, top: topFor(y) };
  // 4. back onto the screen until all of it is visible
  await walkTo(x, y, 'walk', tok, 40);
  if (tok.cancelled) {
    releaseDrag(); return;
  }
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
