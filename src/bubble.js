// Her speech bubble, drawn in the pixel font on its own canvas.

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
  const partial = bubbleLines.map((ln) => {
    const take = Math.max(0, Math.min(ln.length, left));
    left -= take;
    return ln.slice(0, take);
  });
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
    if (skipped) {
      bubbleShown = total;
      placeBubble(true);
      break;
    }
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
  quickSay._t = setTimeout(() => {
    if (!bubbleSkip) bubble.classList.add('hidden');
  }, ms);
}
