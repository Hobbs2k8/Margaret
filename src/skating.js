// Ice skating: long curves, a spin, and a not very graceful finish.

const skateLine = deck(antics.skate_lines || ['wheee']);

function startSkate(seconds) {
  const t = now();
  setTarget(M.x, M.y); M.vx = M.vy = 0;
  const side = M.x < W / 2 ? 1 : -1;
  M.skate = { until: t + seconds, stage: 'glide', speed: 0, h: M.dir, side, tx: 0, ty: 0 };
  nextCurve();
  emote(skateLine(), 1.8);
}

function nextCurve() {   // sweep from side to side in big loops
  const k = M.skate;
  k.tx = W * (k.side > 0 ? rand(0.68, 0.84) : rand(0.16, 0.32));
  k.ty = H * rand(0.42, 0.86);
  k.side *= -1;
}

function updateSkate(t, dt) {
  const k = M.skate;
  if (k.stage === 'glide') {
    k.speed += ((t > k.until - 0.8 ? 60 : 270) - k.speed) * Math.min(1, dt * 2);
    const want = Math.atan2(k.ty - M.y, k.tx - M.x);
    const diff = Math.atan2(Math.sin(want - k.h), Math.cos(want - k.h));
    k.h += clamp(diff, -2.6 * dt, 2.6 * dt);
    M.x = clamp(M.x + Math.cos(k.h) * k.speed * dt, 60, W - 60);
    M.y = clamp(M.y + Math.sin(k.h) * k.speed * 0.6 * dt, 130, H - 20);
    if (dist(M.x, M.y, k.tx, k.ty) < 130) nextCurve();
    const p = ice[ice.length - 1];
    if (!p || dist(p.x, p.y, M.x, M.y) > 2.5 * PS) ice.push({ x: M.x, y: M.y, born: t });
    M.dir = k.h;
    if (t > k.until) {
      k.stage = 'spin';
      k.until = t + 1.7;
      k.spun = 0;
    }
  } else if (k.stage === 'spin') {
    M.dir += 15 * dt;
    if (t > k.spun) {
      k.spun = t + 0.45; sparkle(M.x, M.y - 20, 5);
    }
    if (t > k.until) {
      k.stage = 'oops';
      k.until = t + 1.5;
      M.flopUntil = k.until;
      emote('oof', 1.3);
    }
  } else if (t > k.until) {
    M.skate = null; M.flopUntil = 0;
    hop(260);
    M.happy = 2.5;
    emote('ta-da!', 1.8);
    sparkle(M.x, headTopY(), 8);
  }
  M.tx = M.x;
  M.ty = M.y;
  M.vx = M.vy = 0;
}
