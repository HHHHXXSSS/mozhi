import { INK, SAND, UNKNOWN, runsFrom, type Brush, type Level } from "./levels";

export type GameEvent = "ink" | "sand" | "erase" | "satisfied" | "hint" | "check" | "reset" | "win";

interface Change {
  idx: number;
  prev: number;
}

function lineIndexes(level: Level, axis: "row" | "col", i: number): number[] {
  const out: number[] = [];
  if (axis === "row") {
    for (let x = 0; x < level.width; x++) out.push(i * level.width + x);
  } else {
    for (let y = 0; y < level.height; y++) out.push(y * level.width + i);
  }
  return out;
}

export class LevelState {
  readonly level: Level;
  cells: Uint8Array;
  wrong: Uint8Array;
  wrongCount = 0;
  hintsUsed = 0;
  checksUsed = 0;
  elapsedMs = 0;
  running = true;
  solved = false;
  solvedAt = 0;
  overlayShown = false;
  autoSand = true;
  revealAt = new Map<number, number>();
  /** Cells flagged by the last 纠错 check, with the time they were flagged. */
  errorAt = new Map<number, number>();

  onEvent: (event: GameEvent, payload?: unknown) => void = () => {};

  private history: Change[][] = [];
  private stroke: Change[] | null = null;
  private strokeErase = false;
  private strokeBrushIsInk = true;

  constructor(level: Level) {
    this.level = level;
    this.cells = new Uint8Array(level.width * level.height);
    this.wrong = new Uint8Array(level.width * level.height);
  }

  get inkPlaced(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === INK) n++;
    return n;
  }

  get sandPlaced(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === SAND) n++;
    return n;
  }

  cellAt(idx: number): number {
    return this.cells[idx];
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  private push(idx: number) {
    if (!this.stroke) return;
    this.stroke.push({ idx, prev: this.cells[idx] });
  }

  beginStroke(idx: number, brush: Brush) {
    if (this.solved) return;
    this.stroke = [];
    this.strokeBrushIsInk = brush === "ink";
    const current = this.cells[idx];
    if (brush === "erase") this.strokeErase = true;
    else if (brush === "ink") this.strokeErase = current === INK;
    else this.strokeErase = current === SAND;
  }

  paint(idx: number) {
    if (this.solved || !this.stroke) return;
    const cells = this.cells;
    const current = cells[idx];
    if (this.strokeErase) {
      if (current === UNKNOWN) return;
      this.push(idx);
      cells[idx] = UNKNOWN;
      this.wrong[idx] = 0;
      this.errorAt.delete(idx);
      this.onEvent("erase");
      return;
    }
    const target = this.strokeBrushIsInk ? INK : SAND;
    if (current === target) return;
    this.push(idx);
    cells[idx] = target;
    this.errorAt.delete(idx);
    if (target === INK) {
      if (this.level.solution[idx] !== INK) {
        // Mistake tracking stays silent: the board never shows live error hints.
        if (!this.wrong[idx]) this.wrongCount++;
        this.wrong[idx] = 1;
      } else {
        this.wrong[idx] = 0;
      }
      this.onEvent("ink", idx);
      this.revealAt.delete(idx);
      if (this.autoSand) {
        const y = Math.floor(idx / this.level.width);
        const x = idx % this.level.width;
        this.autoSandLine("row", y);
        this.autoSandLine("col", x);
      }
    } else {
      this.onEvent("sand", idx);
    }
  }

  endStroke() {
    if (!this.stroke) return;
    if (this.stroke.length) this.history.push(this.stroke);
    this.stroke = null;
    this.checkSolved();
  }

  private autoSandLine(axis: "row" | "col", i: number) {
    const idxs = lineIndexes(this.level, axis, i);
    const marks = idxs.map((p) => (this.cells[p] === INK ? 1 : 0));
    const clue = axis === "row" ? this.level.rowClues[i] : this.level.colClues[i];
    const runs = runsFrom(marks);
    if (runs.length !== clue.length) return;
    for (let k = 0; k < runs.length; k++) if (runs[k] !== clue[k]) return;
    // The line is complete: every remaining unknown cell must be blank.
    let changed = false;
    for (const p of idxs) {
      if (this.cells[p] === UNKNOWN) {
        this.push(p);
        this.cells[p] = SAND;
        changed = true;
      }
    }
    if (changed) this.onEvent("satisfied", { axis, i });
  }

  undo(): boolean {
    const group = this.history.pop();
    if (!group) return false;
    for (let i = group.length - 1; i >= 0; i--) {
      const { idx, prev } = group[i];
      this.cells[idx] = prev;
      this.wrong[idx] = prev === INK && this.level.solution[idx] !== INK ? 1 : 0;
      this.errorAt.delete(idx);
    }
    return true;
  }

  /** Cells that disagree with the picture: ink on a blank, or a blank mark on ink. */
  mistakes(): number[] {
    const bad: number[] = [];
    const sol = this.level.solution;
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (c === INK && sol[i] !== INK) bad.push(i);
      else if (c === SAND && sol[i] === INK) bad.push(i);
    }
    return bad;
  }

  /** 纠错: flag the cells that disagree with the picture, and count the use. */
  check(): number[] {
    if (this.solved) return [];
    const bad = this.mistakes();
    const now = performance.now();
    this.errorAt.clear();
    for (const idx of bad) this.errorAt.set(idx, now);
    this.checksUsed++;
    this.onEvent("check", bad);
    return bad;
  }

  hint(): number[] {
    if (this.solved) return [];
    const W = this.level.width;
    const H = this.level.height;
    let best: { cells: number[]; remaining: number } | null = null;
    for (let y = 0; y < H; y++) {
      const idxs = lineIndexes(this.level, "row", y);
      const remaining = idxs.filter(
        (p) => this.level.solution[p] === INK && this.cells[p] !== INK,
      ).length;
      if (remaining > 0 && (!best || remaining < best.remaining)) best = { cells: idxs, remaining };
    }
    for (let x = 0; x < W; x++) {
      const idxs = lineIndexes(this.level, "col", x);
      const remaining = idxs.filter(
        (p) => this.level.solution[p] === INK && this.cells[p] !== INK,
      ).length;
      if (remaining > 0 && (!best || remaining < best.remaining)) best = { cells: idxs, remaining };
    }
    if (!best) return [];
    const group: Change[] = [];
    const revealed: number[] = [];
    for (const p of best.cells) {
      const want = this.level.solution[p] === INK ? INK : SAND;
      if (this.cells[p] === want) continue;
      group.push({ idx: p, prev: this.cells[p] });
      this.cells[p] = want;
      this.wrong[p] = 0;
      if (want === INK) revealed.push(p);
      this.revealAt.set(p, performance.now());
    }
    if (group.length) this.history.push(group);
    this.hintsUsed++;
    this.onEvent("hint", revealed);
    this.checkSolved();
    return revealed;
  }

  reset() {
    this.cells.fill(UNKNOWN);
    this.wrong.fill(0);
    this.history = [];
    this.stroke = null;
    this.wrongCount = 0;
    this.hintsUsed = 0;
    this.checksUsed = 0;
    this.elapsedMs = 0;
    this.solved = false;
    this.overlayShown = false;
    this.revealAt.clear();
    this.errorAt.clear();
    this.onEvent("reset");
  }

  private checkSolved() {
    if (this.solved) return;
    const sol = this.level.solution;
    for (let i = 0; i < sol.length; i++) {
      if (sol[i] === INK && this.cells[i] !== INK) return;
      if (sol[i] !== INK && this.cells[i] === INK) return;
    }
    this.solved = true;
    this.solvedAt = performance.now();
    this.onEvent("win");
  }

  tick(dtMs: number) {
    if (this.running && !this.solved) this.elapsedMs += dtMs;
  }
}
