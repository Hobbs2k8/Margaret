// Shared by everything: settings from story.yaml, the canvases and a few small helpers.
// The files in index.html are plain scripts loaded in order, so they share these names.

const api = window.margaret;
const { config, storyUrl, fast, demo, bounds } = api.getConfig();

const character = config.character || {};
const NAME = character.name || 'Margaret';
const SCALE = Number(character.size) || 1;
const MP = window.MargaretPixel;
const P = MP.palette(character.fur_color || '#e0782f', character.bandana_letters || '#a81c30');
const PS = Math.max(1, Math.round(2 * SCALE));   // screen pixels per art pixel
const mischief = config.mischief || {};
const antics = config.antics || {};

// ---------- helpers ----------
const now = () => performance.now() / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
// Everything floats on a pixel grid that matches her sprite.
const snap = (v) => Math.round(v / PS) * PS;

// Shuffled deck so random picks don't repeat back-to-back (like Desktop Goose's Deck).
function deck(list) {
  let order = [], i = 0;
  return () => {
    if (!list.length) return undefined;
    if (i >= order.length) {
      const last = order[order.length - 1];
      order = list.map((_, k) => k).sort(() => Math.random() - 0.5);
      if (order.length > 1 && order[0] === last) order.push(order.shift());
      i = 0;
    }
    return list[order[i++]];
  };
}

// ---------- {name}, {age} and friends ----------
const dateText = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || ''));
function age() {
  if (!config.her_birthday) return '';
  const born = new Date(dateText(config.her_birthday) + 'T12:00:00');
  const appear = dateText(config.appear_on);
  // no date set: count a birthday that's up to two weeks away, in case she opens it early
  const soon = Date.now() + (appear ? 0 : 14 * 864e5);
  const day = new Date(Math.max(soon, new Date(appear + 'T12:00:00').getTime() || 0));
  const years = day.getFullYear() - born.getFullYear();
  const months = day.getMonth() - born.getMonth();
  const notYet = months < 0 || (months === 0 && day.getDate() < born.getDate());
  return String(notYet ? years - 1 : years);
}
const words = {
  name: config.her_name || 'you',
  you: config.your_name || 'someone who loves you',
  character: NAME,
  age: age(),
  ...(config.words || {}),
};
const fill = (text) => String(text ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in words ? words[k] : m));

// ---------- canvases ----------
const fx = document.getElementById('fx');
const fxc = fx.getContext('2d');
const sprite = document.getElementById('margaret');
const sc = sprite.getContext('2d', { willReadFrequently: true });
const bubble = document.getElementById('bubble');
const bubbleCanvas = document.getElementById('bubble-canvas');
const bctx = bubbleCanvas.getContext('2d');
const PF = window.PixelFont;
const MF = window.MargaretFriends;
const INK = '#3a2028', HALO = '#fff8ec';
const itemsLayer = document.getElementById('items');
const DPR = window.devicePixelRatio || 1;

let W = bounds.width, H = bounds.height;
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  fx.width = W * DPR; fx.height = H * DPR;
  fx.style.width = W + 'px'; fx.style.height = H + 'px';
}
resize();

let pace = 'full';   // how often frames are drawn, see app.js
