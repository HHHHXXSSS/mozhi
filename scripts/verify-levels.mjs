// Verifies every level in src/game/levels.json:
//  - each row string has the stated grid width
//  - the nonogram clues admit exactly one solution (the authored pattern)
// Prints the patterns so the shapes can be eyeballed in the terminal.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, "..", "src", "game", "levels.json"), "utf8"));

function runsOf(bits) {
  const runs = [];
  let n = 0;
  for (const b of bits) {
    if (b) n++;
    else if (n) {
      runs.push(n);
      n = 0;
    }
  }
  if (n) runs.push(n);
  return runs;
}

/** All fill masks for a line of `len` cells with the given run clues. */
function placements(clue, len) {
  const out = [];
  const k = clue.length;
  if (k === 0) return [0];
  const minNeeded = clue.reduce((a, b) => a + b, 0) + (k - 1);
  if (minNeeded > len) return out;
  const start = new Array(k).fill(0);
  const place = (i) => {
    if (i === k) {
      let mask = 0;
      for (let j = 0; j < k; j++) {
        for (let p = 0; p < clue[j]; p++) mask |= 1 << (start[j] + p);
      }
      out.push(mask);
      return;
    }
    const from = i === 0 ? 0 : start[i - 1] + clue[i - 1] + 1;
    let remainingAfter = 0;
    for (let j = i + 1; j < k; j++) remainingAfter += clue[j] + 1;
    const last = len - remainingAfter - clue[i];
    for (let s = from; s <= last; s++) {
      start[i] = s;
      place(i + 1);
    }
  };
  place(0);
  return out;
}

const UNKNOWN = 0;
const FILL = 1;
const EMPTY = 2;

function solve(rows, cols, W, H, clueRows, clueCols, limit = 2) {
  const rowPl = clueRows.map((c) => placements(c, W));
  const colPl = clueCols.map((c) => placements(c, H));
  const grid = new Uint8Array(W * H); // UNKNOWN everywhere
  const solutions = [];

  function lineStates(line, masks, isRow, idx) {
    let anyFill = 0;
    let anyEmpty = 0;
    let count = 0;
    const at = isRow ? (i) => idx * W + i : (i) => i * W + idx;
    for (const mask of masks) {
      let ok = true;
      for (let i = 0; i < (isRow ? W : H); i++) {
        const st = grid[at(i)];
        if (st === UNKNOWN) continue;
        const on = mask & (1 << i) ? FILL : EMPTY;
        if (st !== on) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      count++;
      for (let i = 0; i < (isRow ? W : H); i++) {
        if (mask & (1 << i)) anyFill |= 1 << i;
        else anyEmpty |= 1 << i;
      }
    }
    return { count, anyFill, anyEmpty, at, len: isRow ? W : H };
  }

  function propagate() {
    let changed = true;
    while (changed) {
      changed = false;
      for (let y = 0; y < H; y++) {
        const { count, anyFill, anyEmpty, at, len } = lineStates("row", rowPl[y], true, y);
        if (count === 0) return false;
        for (let i = 0; i < len; i++) {
          const p = at(i);
          if (grid[p] !== UNKNOWN) continue;
          const f = anyFill & (1 << i);
          const e = anyEmpty & (1 << i);
          if (f && !e) {
            grid[p] = FILL;
            changed = true;
          } else if (e && !f) {
            grid[p] = EMPTY;
            changed = true;
          }
        }
      }
      for (let x = 0; x < W; x++) {
        const { count, anyFill, anyEmpty, at, len } = lineStates("col", colPl[x], false, x);
        if (count === 0) return false;
        for (let i = 0; i < len; i++) {
          const p = at(i);
          if (grid[p] !== UNKNOWN) continue;
          const f = anyFill & (1 << i);
          const e = anyEmpty & (1 << i);
          if (f && !e) {
            grid[p] = FILL;
            changed = true;
          } else if (e && !f) {
            grid[p] = EMPTY;
            changed = true;
          }
        }
      }
    }
    return true;
  }

  function search() {
    if (solutions.length >= limit) return;
    const snapshot = grid.slice();
    if (!propagate()) {
      grid.set(snapshot);
      return;
    }
    let target = -1;
    for (let p = 0; p < grid.length; p++) {
      if (grid[p] === UNKNOWN) {
        target = p;
        break;
      }
    }
    if (target < 0) {
      solutions.push(grid.slice());
      grid.set(snapshot);
      return;
    }
    for (const val of [FILL, EMPTY]) {
      grid[target] = val;
      search();
      grid.set(snapshot);
      if (solutions.length >= limit) return;
    }
  }

  search();
  return solutions;
}

let failures = 0;
let total = 0;

for (const chapter of data.chapters) {
  console.log(`\n=== ${chapter.id} ${chapter.title} ===`);
  for (const level of chapter.levels) {
    total++;
    const H = level.pattern.length;
    const W = level.pattern[0].length;
    const badRows = level.pattern.filter((r) => r.length !== W);
    if (badRows.length) {
      console.log(`  ✗ ${level.id} ${level.title}: ${badRows.length} row(s) not width ${W}: ${JSON.stringify(badRows)}`);
      failures++;
      continue;
    }
    const grid = level.pattern.map((r) => [...r].map((c) => c === "#"));
    const clueRows = grid.map(runsOf);
    const clueCols = [];
    for (let x = 0; x < W; x++) clueCols.push(runsOf(grid.map((r) => r[x])));

    const solutions = solve(level.pattern, null, W, H, clueRows, clueCols, 2);
    const unique = solutions.length === 1;
    if (!unique) failures++;
    console.log(`  ${unique ? "✓" : "✗"} ${level.id} ${level.title} ${W}×${H} — ${unique ? "唯一解" : `${solutions.length}+ 个解`}`);
    if (!unique) {
      for (const s of solutions) {
        console.log("    alt:");
        for (let y = 0; y < H; y++) {
          let line = "      ";
          for (let x = 0; x < W; x++) line += s[y * W + x] === FILL ? "█" : "·";
          console.log(line);
        }
      }
    }
    for (const r of level.pattern) {
      console.log("    " + [...r].map((c) => (c === "#" ? "█" : "·")).join(" "));
    }
  }
}

console.log(`\n${total - failures}/${total} levels valid.`);
process.exit(failures ? 1 : 0);
