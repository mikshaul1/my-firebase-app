// Original neon street circuit, inspired by Las Vegas.
// Defined by control points → smoothed with Catmull-Rom → resampled at a fixed spacing.

const CONTROL = [
  [1350, 1600], [2000, 1600], [2600, 1600],             // "The Strip" – main straight (start mid-way)
  [2900, 1520], [2970, 1250], [2820, 1030],              // Turn 1–2
  [2520, 960], [2360, 810], [2500, 660],                 // chicane
  [2800, 570], [2930, 380], [2780, 200], [2470, 240],    // hairpin
  [2000, 400], [1400, 400], [900, 360],                  // back straight
  [600, 250], [340, 340], [250, 640],                    // turn at the top-left corner
  [450, 840], [720, 900], [810, 1080], [600, 1220],      // S
  [330, 1250], [210, 1430], [400, 1600], [800, 1600]
];

export const HALF_WIDTH = 95;   // half the asphalt width
export const RUNOFF = 60;       // runoff area up to the wall
export const SPACING = 10;      // distance between samples (world units)

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}

function build() {
  const n = CONTROL.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < 40; k++) dense.push(catmull(p0, p1, p2, p3, k / 40));
  }
  // resample at a uniform spacing
  const pts = [dense[0]];
  let carry = 0;
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i], b = dense[(i + 1) % dense.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = SPACING - carry;
    while (d <= segLen) {
      const t = d / segLen;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      d += SPACING;
    }
    carry = segLen - (d - SPACING);
  }
  if (Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) < SPACING * 0.5) pts.pop();

  const N = pts.length;
  const x = new Float32Array(N), y = new Float32Array(N), heading = new Float32Array(N);
  for (let i = 0; i < N; i++) { x[i] = pts[i][0]; y[i] = pts[i][1]; }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    heading[i] = Math.atan2(y[j] - y[i], x[j] - x[i]);
  }
  // local radius of curvature (for AI speed planning)
  const radius = new Float32Array(N);
  const K = 8;
  for (let i = 0; i < N; i++) {
    let d = heading[(i + K) % N] - heading[(i - K + N) % N];
    d = Math.atan2(Math.sin(d), Math.cos(d));
    radius[i] = Math.min(5000, (2 * K * SPACING) / Math.max(1e-4, Math.abs(d)));
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < N; i++) {
    minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]);
    minY = Math.min(minY, y[i]); maxY = Math.max(maxY, y[i]);
  }
  const pad = HALF_WIDTH + RUNOFF + 260;
  return {
    N, x, y, heading, radius,
    length: N * SPACING,
    bounds: { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad }
  };
}

export const TRACK = build();

/** Find the nearest sample to (px,py) near index hint (local search only, which prevents shortcuts). */
export function nearest(px, py, hint, range = 25) {
  const { N, x, y } = TRACK;
  let best = hint, bestD = Infinity;
  for (let k = -range; k <= range; k++) {
    const i = (hint + k + N) % N;
    const dx = px - x[i], dy = py - y[i];
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // signed lateral distance (positive = right of the direction of travel)
  const h = TRACK.heading[best];
  const dx = px - x[best], dy = py - y[best];
  const lateral = -Math.sin(h) * dx + Math.cos(h) * dy;
  const along = Math.cos(h) * dx + Math.sin(h) * dy;
  return { i: best, lateral, along };
}

/** Point on the track at index i with lateral offset */
export function pointAt(i, lateral = 0) {
  const { N, x, y, heading } = TRACK;
  i = ((Math.round(i) % N) + N) % N;
  const h = heading[i];
  return { x: x[i] - Math.sin(h) * lateral, y: y[i] + Math.cos(h) * lateral, h };
}

// ---------- drawing (pre-rendered to an offscreen canvas) ----------

function strokeTrack(ctx, width, style, dash) {
  const { N, x, y } = TRACK;
  ctx.beginPath();
  ctx.moveTo(x[0], y[0]);
  for (let i = 1; i < N; i++) ctx.lineTo(x[i], y[i]);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

/** repeating city tile – fills the view beyond the pre-rendered map edges */
let tile = null;
export function cityTile() {
  if (tile) return tile;
  const S = 600, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d'), r = rng(7);
  const neon = ['#ff2e88', '#19e6ff', '#ffd23f', '#b26bff', '#3cff78'];
  g.fillStyle = '#0c0920'; g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(255,255,255,0.03)';
  g.fillRect(0, 0, S, 30); g.fillRect(0, 0, 30, S); g.fillRect(0, 300, S, 30); g.fillRect(300, 0, 30, S);
  for (let qx = 0; qx < 2; qx++) for (let qy = 0; qy < 2; qy++) {
    const bx = 50 + qx * 300 + r() * 40, by = 50 + qy * 300 + r() * 40;
    const bw = 120 + r() * 80, bh = 120 + r() * 80, c = neon[Math.floor(r() * neon.length)];
    g.fillStyle = '#17112e'; g.fillRect(bx, by, bw, bh);
    g.strokeStyle = c; g.globalAlpha = 0.55; g.lineWidth = 3; g.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);
    g.globalAlpha = 0.25; g.fillStyle = c;
    for (let wy = by + 16; wy < by + bh - 16; wy += 22)
      for (let wx = bx + 16; wx < bx + bw - 16; wx += 22) if (r() > 0.45) g.fillRect(wx, wy, 8, 8);
    g.globalAlpha = 1;
  }
  tile = cv;
  return tile;
}

let cache = null;
export function renderTrack(scale = 1) {
  if (cache && cache.scale === scale) return cache;
  const b = TRACK.bounds;
  const W = b.maxX - b.minX, H = b.maxY - b.minY;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(W * scale); cv.height = Math.ceil(H * scale);
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);
  ctx.translate(-b.minX, -b.minY);

  // background – night city
  ctx.fillStyle = '#0c0920';
  ctx.fillRect(b.minX, b.minY, W, H);
  // streets
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 30;
  for (let gx = Math.floor(b.minX / 300) * 300; gx < b.maxX; gx += 300) { ctx.beginPath(); ctx.moveTo(gx, b.minY); ctx.lineTo(gx, b.maxY); ctx.stroke(); }
  for (let gy = Math.floor(b.minY / 300) * 300; gy < b.maxY; gy += 300) { ctx.beginPath(); ctx.moveTo(b.minX, gy); ctx.lineTo(b.maxX, gy); ctx.stroke(); }
  // neon buildings (roofs)
  const r = rng(42);
  const neon = ['#ff2e88', '#19e6ff', '#ffd23f', '#b26bff', '#3cff78'];
  for (let k = 0; k < 260; k++) {
    const bx = b.minX + r() * W, by = b.minY + r() * H;
    const bw = 60 + r() * 140, bh = 60 + r() * 140;
    const c = neon[Math.floor(r() * neon.length)];
    ctx.fillStyle = '#17112e';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = c; ctx.globalAlpha = 0.55; ctx.lineWidth = 3;
    ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);
    ctx.globalAlpha = 0.25; ctx.fillStyle = c;
    for (let wy = by + 16; wy < by + bh - 16; wy += 22)
      for (let wx = bx + 16; wx < bx + bw - 16; wx += 22)
        if (r() > 0.45) ctx.fillRect(wx, wy, 8, 8);
    ctx.globalAlpha = 1;
  }

  const hw = HALF_WIDTH, ro = RUNOFF;
  // wall: neon glow
  ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 30;
  strokeTrack(ctx, 2 * (hw + ro) + 14, '#ff2e88');
  ctx.shadowBlur = 0;
  strokeTrack(ctx, 2 * (hw + ro) + 6, '#19e6ff');
  strokeTrack(ctx, 2 * (hw + ro), '#231b3d');            // runoff
  strokeTrack(ctx, 2 * hw + 16, '#ffffff', [24, 24]);    // kerbs
  ctx.lineDashOffset = 24;
  strokeTrack(ctx, 2 * hw + 16, '#e8183f', [24, 24]);
  ctx.lineDashOffset = 0;
  strokeTrack(ctx, 2 * hw, '#34323f');                   // asphalt
  strokeTrack(ctx, 2, 'rgba(255,255,255,0.12)', [30, 40]); // centre line

  // start/finish line – checkered pattern
  const p = pointAt(0);
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(p.h);
  const sq = 10;
  for (let row = 0; row < 2; row++)
    for (let c = -hw; c < hw; c += sq) {
      ctx.fillStyle = ((c / sq + row) & 1) ? '#fff' : '#111';
      ctx.fillRect(row * sq - sq, c, sq, sq);
    }
  ctx.restore();

  // grid boxes
  for (let g = 0; g < 8; g++) {
    const s = gridSlot(g);
    ctx.save();
    ctx.translate(s.x, s.y); ctx.rotate(s.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(30, -18); ctx.lineTo(30, 18); ctx.moveTo(30, -18); ctx.lineTo(10, -18); ctx.moveTo(30, 18); ctx.lineTo(10, 18); ctx.stroke();
    ctx.restore();
  }

  // inscription on the main straight
  const t = pointAt(70);
  ctx.save();
  ctx.translate(t.x, t.y); ctx.rotate(t.h);
  ctx.font = 'bold 64px Rubik, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillText('THE STRIP', 0, 0);
  ctx.restore();

  cache = { canvas: cv, scale, bounds: b };
  return cache;
}

/** Starting grid positions (0 = pole) behind the start line */
export function gridSlot(g) {
  const back = 6 + g * 5;            // samples behind the line
  const side = (g % 2 === 0 ? -1 : 1) * 38;
  const i = TRACK.N - back;
  const p = pointAt(i, side);
  return { ...p, i, back };
}
