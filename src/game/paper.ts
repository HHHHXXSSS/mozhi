export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SERIF = '"Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", "Source Han Serif SC", serif';

let noiseTile: HTMLCanvasElement | null = null;

function getNoiseTile(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const size = 220;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const rnd = mulberry32(20240607);
  for (let i = 0; i < size * size; i++) {
    const v = rnd();
    const grain = v * v * v;
    img.data[i * 4] = 96;
    img.data[i * 4 + 1] = 84;
    img.data[i * 4 + 2] = 62;
    img.data[i * 4 + 3] = Math.round(grain * 130);
  }
  g.putImageData(img, 0, 0);
  noiseTile = c;
  return c;
}

function ridge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  color: [number, number, number],
  alpha: number,
  seed: number,
) {
  const rnd = mulberry32(seed);
  const peaks = 3 + Math.floor(rnd() * 3);
  const path = new Path2D();
  path.moveTo(-w * 0.08, baseY);
  let x = -w * 0.08;
  for (let i = 0; i < peaks; i++) {
    const nextX = -w * 0.08 + ((w * 1.16) * (i + 1)) / peaks;
    const midX = x + (nextX - x) * (0.32 + rnd() * 0.22);
    const peakY = baseY - amp * (0.55 + rnd() * 0.45);
    const shoulderY = baseY - amp * (0.18 + rnd() * 0.2);
    // rising flank with a soft shoulder, then a crisp summit
    path.quadraticCurveTo(x + (midX - x) * 0.55, peakY + amp * 0.34, midX, peakY);
    path.lineTo(midX + (nextX - midX) * 0.16, peakY + amp * 0.06);
    path.quadraticCurveTo(nextX - (nextX - midX) * 0.24, shoulderY, nextX, shoulderY);
    x = nextX;
  }
  path.lineTo(w * 1.08, baseY + amp * 0.5);
  path.lineTo(w * 1.08, h);
  path.lineTo(-w * 0.08, h);
  path.closePath();

  const grad = ctx.createLinearGradient(0, baseY - amp, 0, h);
  grad.addColorStop(0, `rgba(${color[0]},${color[1]},${color[2]},${alpha})`);
  grad.addColorStop(0.4, `rgba(${color[0]},${color[1]},${color[2]},${alpha * 0.72})`);
  grad.addColorStop(1, `rgba(${color[0]},${color[1]},${color[2]},${alpha * 0.12})`);
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fill(path);
  ctx.clip(path);
  // dry-brush texture inside the mass
  for (let i = 0; i < 160; i++) {
    const px = -w * 0.08 + rnd() * w * 1.16;
    const py = baseY - amp * (rnd() * 1.15);
    const len = 10 + rnd() * 60;
    ctx.strokeStyle = `rgba(${color[0]},${color[1]},${color[2]},${0.03 + rnd() * 0.09})`;
    ctx.lineWidth = 0.8 + rnd() * 2.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + len, py - len * (0.05 + rnd() * 0.22));
    ctx.stroke();
  }
  ctx.restore();

  // crisp ridge line
  ctx.save();
  ctx.strokeStyle = `rgba(${color[0]},${color[1]},${color[2]},${Math.min(0.5, alpha * 1.9)})`;
  ctx.lineWidth = 1.1;
  ctx.stroke(path);
  ctx.restore();
}

/** Paints the whole page background: rice paper, grain, faint ink landscape. */
export function paintBackdrop(canvas: HTMLCanvasElement, mode: "home" | "app") {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const base = ctx.createLinearGradient(0, 0, w * 0.25, h);
  base.addColorStop(0, "#f5efe2");
  base.addColorStop(0.55, "#efe7d7");
  base.addColorStop(1, "#e7dcc6");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // warm bloom
  const bloom = ctx.createRadialGradient(w * 0.5, h * 0.16, 0, w * 0.5, h * 0.16, Math.max(w, h) * 0.7);
  bloom.addColorStop(0, "rgba(255,253,246,0.85)");
  bloom.addColorStop(1, "rgba(255,253,246,0)");
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, w, h);

  // paper fibre grain
  ctx.save();
  const tile = getNoiseTile();
  const pattern = ctx.createPattern(tile, "repeat");
  if (pattern) {
    ctx.globalAlpha = mode === "home" ? 0.5 : 0.38;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // stray fibres
  const rnd = mulberry32(mode === "home" ? 71234 : 99117);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 320; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const len = 6 + rnd() * 34;
    const a = (rnd() - 0.5) * 0.9;
    ctx.strokeStyle = `rgba(120,104,74,${0.02 + rnd() * 0.04})`;
    ctx.lineWidth = 0.6 + rnd() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 - 2, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();

  // faint cloud stains
  for (let i = 0; i < 4; i++) {
    const cx = rnd() * w;
    const cy = rnd() * h;
    const r = Math.min(w, h) * (0.18 + rnd() * 0.3);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(150,128,92,${0.035 + rnd() * 0.03})`);
    g.addColorStop(1, "rgba(150,128,92,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  if (mode === "home") {
    // moon
    const mx = w * 0.74;
    const my = h * 0.21;
    const mr = Math.min(w, h) * 0.068;
    const glow = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.6);
    glow.addColorStop(0, "rgba(255,252,242,0.95)");
    glow.addColorStop(0.45, "rgba(255,250,236,0.34)");
    glow.addColorStop(1, "rgba(255,250,236,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(mx - mr * 3.6, my - mr * 3.6, mr * 7.2, mr * 7.2);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,253,246,0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(176,138,74,0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ridge(ctx, w, h, h * 0.7, Math.min(h * 0.26, 210), [152, 142, 120], 0.2, 4471);
    ridge(ctx, w, h, h * 0.85, Math.min(h * 0.2, 175), [98, 92, 76], 0.24, 8813);
    ridge(ctx, w, h, h * 1.0, Math.min(h * 0.14, 120), [40, 38, 33], 0.26, 1201);
  } else {
    ridge(ctx, w, h, h * 1.06, Math.min(h * 0.3, 170), [110, 100, 82], 0.1, 5501);
  }

  // vignette + edges
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  vig.addColorStop(0, "rgba(110,92,64,0)");
  vig.addColorStop(1, "rgba(110,92,64,0.2)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

/** A tapered horizontal brush stroke, used under headings. */
export function paintBrushRule(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const rnd = mulberry32(31337);
  const cy = h * 0.5;
  // body
  ctx.beginPath();
  ctx.moveTo(w * 0.03, cy + 1);
  ctx.quadraticCurveTo(w * 0.4, cy - h * 0.42, w * 0.97, cy - 0.8);
  ctx.quadraticCurveTo(w * 0.55, cy + h * 0.42, w * 0.03, cy + 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "rgba(27,26,23,0.2)");
  g.addColorStop(0.12, "rgba(27,26,23,0.86)");
  g.addColorStop(0.78, "rgba(27,26,23,0.74)");
  g.addColorStop(1, "rgba(27,26,23,0.12)");
  ctx.fillStyle = g;
  ctx.fill();
  // bristle streaks
  for (let i = 0; i < 34; i++) {
    const t = rnd();
    const x0 = w * (0.04 + t * 0.86);
    const len = w * (0.05 + rnd() * 0.2);
    const yy = cy + (rnd() - 0.5) * h * 0.8;
    ctx.strokeStyle = `rgba(27,26,23,${0.06 + rnd() * 0.2})`;
    ctx.lineWidth = 0.7 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x0, yy);
    ctx.lineTo(x0 + len, yy + (rnd() - 0.5) * 1.6);
    ctx.stroke();
  }
}

/** Vermillion seal with two stacked characters. */
export function paintSeal(canvas: HTMLCanvasElement, chars: string[]) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.max(24, Math.round(Math.min(rect.width, rect.height) || 64));
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const rnd = mulberry32(90210);
  const pad = size * 0.06;
  const r = size * 0.14;
  ctx.save();
  ctx.beginPath();
  const pts: Array<[number, number]> = [];
  const jitter = () => (rnd() - 0.5) * size * 0.035;
  pts.push([pad + r, pad]);
  pts.push([size - pad - r, pad]);
  pts.push([size - pad, pad + r]);
  pts.push([size - pad, size - pad - r]);
  pts.push([size - pad - r, size - pad]);
  pts.push([pad + r, size - pad]);
  pts.push([pad, size - pad - r]);
  pts.push([pad, pad + r]);
  pts.forEach(([x, y], i) => {
    const jx = x + jitter();
    const jy = y + jitter();
    if (i === 0) ctx.moveTo(jx, jy);
    else ctx.lineTo(jx, jy);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(178,52,40,0.92)";
  ctx.fill();
  ctx.restore();

  // inner carved border, like a seal's 白文 edge
  ctx.save();
  ctx.strokeStyle = "rgba(247,241,229,0.55)";
  ctx.lineWidth = Math.max(1, size * 0.028);
  ctx.strokeRect(size * 0.13, size * 0.13, size * 0.74, size * 0.74);
  ctx.restore();

  ctx.fillStyle = "rgba(247,241,229,0.95)";
  ctx.font = `${size * 0.3}px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const n = chars.length;
  const step = (size * 0.6) / n;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, size / 2, size * 0.2 + step * (i + 0.5));
  });
}

export { SERIF };
