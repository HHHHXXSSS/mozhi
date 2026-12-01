import type { LevelState } from "./engine";
import { INK, SAND, runsFrom, type Brush, type Level } from "./levels";
import { mulberry32, SERIF } from "./paper";

interface Layout {
  cell: number;
  sheetX: number;
  sheetY: number;
  sheetW: number;
  sheetH: number;
  gridX: number;
  gridY: number;
  gutterW: number;
  gutterH: number;
  rowSlot: number;
  colSlot: number;
  clueFont: number;
}

const TAU = Math.PI * 2;

function hash01(n: number): number {
  let x = (n * 374761393 + 668265263) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function makeBlob(size: number, rgb: [number, number, number], seed: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const rnd = mulberry32(seed);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.46;
  const phase = rnd() * TAU;
  const steps = 30;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const sq = 1 / Math.pow(Math.pow(Math.abs(cs), 3.0) + Math.pow(Math.abs(sn), 3.0), 1 / 3);
    const wob = 1 + 0.032 * Math.sin(a * 3 + phase) + 0.022 * Math.sin(a * 5 + phase * 1.7) + (rnd() - 0.5) * 0.022;
    const rad = r * sq * wob;
    pts.push([cx + cs * rad, cy + sn * rad]);
  }
  const trace = () => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
  };
  // ink bleed
  g.save();
  g.shadowColor = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.5)`;
  g.shadowBlur = size * 0.07;
  trace();
  g.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.45)`;
  g.fill();
  g.restore();

  trace();
  const grd = g.createRadialGradient(cx - size * 0.08, cy - size * 0.1, size * 0.03, cx, cy, size * 0.6);
  grd.addColorStop(0, `rgba(${rgb[0] + 16},${rgb[1] + 15},${rgb[2] + 12},0.99)`);
  grd.addColorStop(0.62, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.99)`);
  grd.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.96)`);
  g.fillStyle = grd;
  g.fill();

  // dry-brush speckles
  g.save();
  trace();
  g.clip();
  for (let i = 0; i < 22; i++) {
    const a = rnd() * TAU;
    const d = rnd() * r * 0.95;
    const px = cx + Math.cos(a) * d;
    const py = cy + Math.sin(a) * d;
    g.fillStyle = `rgba(255,252,244,${0.02 + rnd() * 0.05})`;
    g.beginPath();
    g.arc(px, py, size * (0.005 + rnd() * 0.01), 0, TAU);
    g.fill();
  }
  g.restore();
  return c;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class BoardRenderer {
  private ctx: CanvasRenderingContext2D;
  private level: Level | null = null;
  private layout: Layout | null = null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private inkSprites: HTMLCanvasElement[] = [];
  private sealSprites: HTMLCanvasElement[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.inkSprites = [0, 1, 2, 3].map((i) => makeBlob(128, [27, 26, 23], 1000 + i * 77));
    this.sealSprites = [0, 1, 2, 3].map((i) => makeBlob(128, [176, 52, 40], 5000 + i * 91));
  }

  setLevel(level: Level) {
    this.level = level;
    this.layout = null;
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.layout = null;
  }

  layoutInfo(): { cell: number; gridX: number; gridY: number; width: number; height: number } | null {
    const l = this.ensureLayout();
    if (!l || !this.level) return null;
    return { cell: l.cell, gridX: l.gridX, gridY: l.gridY, width: this.level.width, height: this.level.height };
  }

  private ensureLayout(): Layout | null {
    if (!this.level) return null;
    if (this.layout) return this.layout;
    const level = this.level;
    const W = level.width;
    const H = level.height;
    const rowSlots = Math.max(1, ...level.rowClues.map((c) => c.length));
    const colSlots = Math.max(1, ...level.colClues.map((c) => c.length));
    const tight = Math.min(this.w, this.h) < 420;
    const smallGrid = W <= 4 && H <= 4;
    const rowSlot = tight ? 0.74 : 0.84;
    const colSlot = tight ? 0.7 : 0.78;
    const padX = tight || smallGrid ? 0.55 : 0.9;
    const padY = tight || smallGrid ? 0.55 : 0.9;
    const availW = Math.max(80, this.w - 8);
    const availH = Math.max(80, this.h - 8);
    const cw = availW / (W + rowSlots * rowSlot + padX * 2);
    const ch = availH / (H + colSlots * colSlot + padY * 2);
    const maxCell = W <= 4 && H <= 4 ? 90 : 74;
    const cell = Math.max(13, Math.min(cw, ch, maxCell));
    const gutterW = rowSlots * rowSlot * cell;
    const gutterH = colSlots * colSlot * cell;
    const sheetW = gutterW + W * cell + padX * cell * 2;
    const sheetH = gutterH + H * cell + padY * cell * 2;
    const sheetX = (this.w - sheetW) / 2;
    const sheetY = (this.h - sheetH) / 2;
    const gridX = sheetX + padX * cell + gutterW;
    const gridY = sheetY + padY * cell + gutterH;
    this.layout = {
      cell,
      sheetX,
      sheetY,
      sheetW,
      sheetH,
      gridX,
      gridY,
      gutterW,
      gutterH,
      rowSlot,
      colSlot,
      clueFont: Math.max(9, Math.min(21, cell * 0.47)),
    };
    return this.layout;
  }

  hitTest(localX: number, localY: number): number {
    const l = this.ensureLayout();
    if (!l || !this.level) return -1;
    const x = Math.floor((localX - l.gridX) / l.cell);
    const y = Math.floor((localY - l.gridY) / l.cell);
    if (x < 0 || y < 0 || x >= this.level.width || y >= this.level.height) return -1;
    return y * this.level.width + x;
  }

  private lineRuns(st: LevelState, axis: "row" | "col", i: number): number[] {
    const level = st.level;
    const marks: number[] = [];
    if (axis === "row") {
      for (let x = 0; x < level.width; x++) marks.push(st.cells[i * level.width + x] === INK ? 1 : 0);
    } else {
      for (let y = 0; y < level.height; y++) marks.push(st.cells[y * level.width + i] === INK ? 1 : 0);
    }
    return runsFrom(marks);
  }

  private sameRuns(a: number[], b: number[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  render(st: LevelState, now: number, hover: number | null, targets: number[] = []) {
    const ctx = this.ctx;
    const level = this.level;
    if (!level) return;
    const l = this.ensureLayout();
    if (!l) return;
    ctx.clearRect(0, 0, this.w, this.h);
    const finished = st.solved ? Math.min(1, Math.max(0, (now - st.solvedAt - 200) / 900)) : 0;
    const sealTone = !!level.seal;

    // ---- the paper sheet ----
    ctx.save();
    ctx.shadowColor = "rgba(90,72,44,0.18)";
    ctx.shadowBlur = l.cell * 0.9;
    ctx.shadowOffsetY = l.cell * 0.12;
    roundRect(ctx, l.sheetX, l.sheetY, l.sheetW, l.sheetH, Math.min(18, l.cell * 0.35));
    const sheetFill = ctx.createLinearGradient(l.sheetX, l.sheetY, l.sheetX + l.sheetW, l.sheetY + l.sheetH);
    sheetFill.addColorStop(0, "rgba(253,250,243,0.88)");
    sheetFill.addColorStop(0.62, "rgba(249,244,234,0.84)");
    sheetFill.addColorStop(1, "rgba(243,236,222,0.82)");
    ctx.fillStyle = sheetFill;
    ctx.fill();
    ctx.restore();
    roundRect(ctx, l.sheetX, l.sheetY, l.sheetW, l.sheetH, Math.min(18, l.cell * 0.35));
    ctx.strokeStyle = "rgba(27,26,23,0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // ---- hovered line tint ----
    if (hover != null && hover >= 0 && !st.solved) {
      const hx = hover % level.width;
      const hy = Math.floor(hover / level.width);
      ctx.fillStyle = "rgba(176,138,74,0.075)";
      ctx.fillRect(l.gridX, l.gridY + hy * l.cell, level.width * l.cell, l.cell);
      ctx.fillRect(l.gridX + hx * l.cell, l.gridY, l.cell, level.height * l.cell);
    }

    // ---- grid ----
    const gridAlpha = 1 - finished;
    if (gridAlpha > 0.02) {
      for (let i = 0; i <= level.width; i++) {
        const major = i % 5 === 0;
        ctx.strokeStyle = `rgba(27,26,23,${(major ? 0.34 : 0.15) * gridAlpha})`;
        ctx.lineWidth = major ? 1.3 : 0.7;
        ctx.beginPath();
        ctx.moveTo(l.gridX + i * l.cell, l.gridY);
        ctx.lineTo(l.gridX + i * l.cell, l.gridY + level.height * l.cell);
        ctx.stroke();
      }
      for (let i = 0; i <= level.height; i++) {
        const major = i % 5 === 0;
        ctx.strokeStyle = `rgba(27,26,23,${(major ? 0.34 : 0.15) * gridAlpha})`;
        ctx.lineWidth = major ? 1.3 : 0.7;
        ctx.beginPath();
        ctx.moveTo(l.gridX, l.gridY + i * l.cell);
        ctx.lineTo(l.gridX + level.width * l.cell, l.gridY + i * l.cell);
        ctx.stroke();
      }
    }

    // ---- clues ----
    const clueAlpha = 1 - finished;
    if (clueAlpha > 0.02) {
      ctx.font = `${l.clueFont}px ${SERIF}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let y = 0; y < level.height; y++) {
        const clue = level.rowClues[y];
        const done = this.sameRuns(this.lineRuns(st, "row", y), clue);
        const cy = l.gridY + y * l.cell + l.cell / 2;
        for (let k = 0; k < clue.length; k++) {
          const cx = l.gridX - l.cell * 0.22 - (clue.length - 1 - k) * l.cell * l.rowSlot;
          ctx.fillStyle = done ? `rgba(27,26,23,${0.2 * clueAlpha})` : `rgba(27,26,23,${0.72 * clueAlpha})`;
          ctx.fillText(String(clue[k]), cx, cy);
        }
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let x = 0; x < level.width; x++) {
        const clue = level.colClues[x];
        const done = this.sameRuns(this.lineRuns(st, "col", x), clue);
        const cx = l.gridX + x * l.cell + l.cell / 2;
        for (let k = 0; k < clue.length; k++) {
          const cy = l.gridY - l.cell * 0.2 - (clue.length - 1 - k) * l.cell * l.colSlot;
          ctx.fillStyle = done ? `rgba(27,26,23,${0.2 * clueAlpha})` : `rgba(27,26,23,${0.72 * clueAlpha})`;
          ctx.fillText(String(clue[k]), cx, cy);
        }
      }
    }

    // ---- gutter rules ----
    ctx.strokeStyle = `rgba(27,26,23,${0.22 * (1 - finished * 0.8)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(l.gridX, l.gridY - l.gutterH * 0.92);
    ctx.lineTo(l.gridX, l.gridY + level.height * l.cell);
    ctx.moveTo(l.gridX - l.gutterW * 0.95, l.gridY);
    ctx.lineTo(l.gridX + level.width * l.cell, l.gridY);
    ctx.stroke();

    // ---- cells ----
    const sprites = sealTone ? this.sealSprites : this.inkSprites;
    ctx.save();
    ctx.beginPath();
    ctx.rect(l.gridX, l.gridY, level.width * l.cell, level.height * l.cell);
    ctx.clip();
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const idx = y * level.width + x;
        const v = st.cells[idx];
        const px = l.gridX + x * l.cell;
        const py = l.gridY + y * l.cell;
        if (v === SAND) {
          ctx.fillStyle = "rgba(58,53,45,0.34)";
          ctx.beginPath();
          ctx.arc(px + l.cell / 2, py + l.cell / 2, Math.max(1.2, l.cell * 0.08), 0, TAU);
          ctx.fill();
          continue;
        }
        if (v !== INK) continue;
        let scale = 1;
        const revealedAt = st.revealAt.get(idx);
        if (revealedAt !== undefined) {
          const age = now - revealedAt;
          if (age < 260) scale *= 0.55 + 0.45 * Math.min(1, age / 260);
        }
        const h1 = hash01(idx * 7 + 3);
        const h2 = hash01(idx * 13 + 11);
        const size = l.cell * 1.16 * scale;
        const ox = (h1 - 0.5) * l.cell * 0.05;
        const oy = (h2 - 0.5) * l.cell * 0.05;
        const sprite = sprites[Math.floor(hash01(idx * 31 + 5) * sprites.length) % sprites.length];
        ctx.drawImage(sprite, px + (l.cell - size) / 2 + ox, py + (l.cell - size) / 2 + oy, size, size);
        if (revealedAt !== undefined) {
          const age = now - revealedAt;
          if (age < 720) {
            const a = 1 - age / 720;
            ctx.strokeStyle = `rgba(176,138,74,${0.5 * a})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(px + l.cell / 2, py + l.cell / 2, l.cell * (0.3 + 0.35 * (1 - a)), 0, TAU);
            ctx.stroke();
          }
        }
      }
    }
    // ---- 纠错 marks: cinnabar cells that disagree with the picture ----
    const checkWindow = 4200;
    for (const [idx, at] of st.errorAt) {
      const age = now - at;
      if (age > checkWindow) {
        st.errorAt.delete(idx);
        continue;
      }
      const fade = Math.min(1, (checkWindow - age) / 800);
      const pulse = 0.5 + 0.5 * Math.sin(now / 240);
      const ex = l.gridX + (idx % level.width) * l.cell;
      const ey = l.gridY + Math.floor(idx / level.width) * l.cell;
      const inset = Math.max(1.5, l.cell * 0.05);
      roundRect(ctx, ex + inset, ey + inset, l.cell - inset * 2, l.cell - inset * 2, Math.min(7, l.cell * 0.18));
      ctx.fillStyle = `rgba(178,58,43,${(0.16 + 0.12 * pulse) * fade})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(178,58,43,${(0.5 + 0.4 * pulse) * fade})`;
      ctx.lineWidth = Math.max(1.6, l.cell * 0.06);
      ctx.stroke();
    }
    // ---- tutorial beacons ----
    if (targets.length) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 330);
      for (const idx of targets) {
        const tx = idx % level.width;
        const ty = Math.floor(idx / level.width);
        const px = l.gridX + tx * l.cell;
        const py = l.gridY + ty * l.cell;
        const inset = Math.max(2, l.cell * 0.06);
        roundRect(ctx, px + inset, py + inset, l.cell - inset * 2, l.cell - inset * 2, Math.min(8, l.cell * 0.2));
        ctx.fillStyle = `rgba(178,58,43,${0.05 + 0.05 * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(178,58,43,${0.36 + 0.42 * pulse})`;
        ctx.lineWidth = Math.max(1.5, l.cell * 0.05);
        ctx.stroke();
      }
    }
    ctx.restore();

    // ---- finished glow ----
    if (finished > 0) {
      const cx = l.gridX + (level.width * l.cell) / 2;
      const cy = l.gridY + (level.height * l.cell) / 2;
      const rad = Math.max(l.sheetW, l.sheetH) * 0.62;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(176,138,74,${0.22 * finished})`);
      g.addColorStop(1, "rgba(176,138,74,0)");
      ctx.fillStyle = g;
      ctx.fillRect(l.sheetX, l.sheetY, l.sheetW, l.sheetH);
    }
  }
}

/** The finished picture, drawn as a small album leaf for the completion card. */
export function renderPainting(canvas: HTMLCanvasElement, level: Level, seed = 3) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  roundRect(ctx, 0.5, 0.5, w - 1, h - 1, Math.min(14, w * 0.06));
  ctx.fillStyle = "rgba(250,246,236,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(27,26,23,0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const pad = Math.min(w, h) * 0.1;
  const cell = Math.min((w - pad * 2) / level.width, (h - pad * 2) / level.height);
  const ox = (w - cell * level.width) / 2;
  const oy = (h - cell * level.height) / 2;
  const sprites = level.seal
    ? [0, 1, 2, 3].map((i) => makeBlob(128, [176, 52, 40], 5000 + i * 91 + seed))
    : [0, 1, 2, 3].map((i) => makeBlob(128, [27, 26, 23], 1000 + i * 77 + seed));
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const idx = y * level.width + x;
      if (level.solution[idx] !== INK) continue;
      const size = cell * 1.16;
      const sprite = sprites[Math.floor(hash01(idx * 31 + seed) * sprites.length) % sprites.length];
      ctx.drawImage(
        sprite,
        ox + x * cell + (cell - size) / 2 + (hash01(idx + 9) - 0.5) * cell * 0.08,
        oy + y * cell + (cell - size) / 2 + (hash01(idx + 21) - 0.5) * cell * 0.08,
        size,
        size,
      );
    }
  }
}

export type { Brush };
