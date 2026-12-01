// Scratch bench: tests candidate patterns for unique-solution nonograms.
// Reads scripts/candidates.json ( [{label, pattern}] ) and prints each grid.
import { readFileSync } from "node:fs";

const candidates = JSON.parse(readFileSync(new URL("./candidates.json", import.meta.url), "utf8"));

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
function placements(clue, len) {
  const out = [];
  const k = clue.length;
  if (k === 0) return [0];
  if (clue.reduce((a, b) => a + b, 0) + (k - 1) > len) return out;
  const start = new Array(k).fill(0);
  const place = (i) => {
    if (i === k) {
      let mask = 0;
      for (let j = 0; j < k; j++) for (let p = 0; p < clue[j]; p++) mask |= 1 << (start[j] + p);
      out.push(mask);
      return;
    }
    const from = i === 0 ? 0 : start[i - 1] + clue[i - 1] + 1;
    let after = 0;
    for (let j = i + 1; j < k; j++) after += clue[j] + 1;
    for (let s = from; s <= len - after - clue[i]; s++) {
      start[i] = s;
      place(i + 1);
    }
  };
  place(0);
  return out;
}
const U = 0, F = 1, E = 2;
function solve(W, H, clueRows, clueCols, limit = 2) {
  const rowPl = clueRows.map((c) => placements(c, W));
  const colPl = clueCols.map((c) => placements(c, H));
  const grid = new Uint8Array(W * H);
  const sols = [];
  function states(masks, isRow, idx) {
    let anyF = 0, anyE = 0, count = 0;
    const at = isRow ? (i) => idx * W + i : (i) => i * W + idx;
    const len = isRow ? W : H;
    for (const mask of masks) {
      let ok = true;
      for (let i = 0; i < len; i++) {
        const st = grid[at(i)];
        if (st === U) continue;
        const on = mask & (1 << i) ? F : E;
        if (st !== on) { ok = false; break; }
      }
      if (!ok) continue;
      count++;
      for (let i = 0; i < len; i++) {
        if (mask & (1 << i)) anyF |= 1 << i;
        else anyE |= 1 << i;
      }
    }
    return { count, anyF, anyE, at, len };
  }
  function prop() {
    let changed = true;
    while (changed) {
      changed = false;
      for (let y = 0; y < H; y++) {
        const s = states(rowPl[y], true, y);
        if (!s.count) return false;
        for (let i = 0; i < s.len; i++) {
          const p = s.at(i);
          if (grid[p] !== U) continue;
          const f = s.anyF & (1 << i), e = s.anyE & (1 << i);
          if (f && !e) { grid[p] = F; changed = true; }
          else if (e && !f) { grid[p] = E; changed = true; }
        }
      }
      for (let x = 0; x < W; x++) {
        const s = states(colPl[x], false, x);
        if (!s.count) return false;
        for (let i = 0; i < s.len; i++) {
          const p = s.at(i);
          if (grid[p] !== U) continue;
          const f = s.anyF & (1 << i), e = s.anyE & (1 << i);
          if (f && !e) { grid[p] = F; changed = true; }
          else if (e && !f) { grid[p] = E; changed = true; }
        }
      }
    }
    return true;
  }
  function search() {
    if (sols.length >= limit) return;
    const snap = grid.slice();
    if (!prop()) { grid.set(snap); return; }
    let t = -1;
    for (let p = 0; p < grid.length; p++) if (grid[p] === U) { t = p; break; }
    if (t < 0) { sols.push(grid.slice()); grid.set(snap); return; }
    for (const v of [F, E]) {
      grid[t] = v;
      search();
      grid.set(snap);
      if (sols.length >= limit) return;
    }
  }
  search();
  return sols;
}

let bad = 0;
for (const c of candidates) {
  const H = c.pattern.length, W = c.pattern[0].length;
  const widthBad = c.pattern.filter((r) => r.length !== W);
  if (widthBad.length) {
    console.log(`\n✗ BAD WIDTH  ${c.label}: ${JSON.stringify(widthBad)}`);
    bad++;
    continue;
  }
  const g = c.pattern.map((r) => [...r].map((ch) => ch === "#"));
  const cr = g.map(runsOf);
  const cc = [];
  for (let x = 0; x < W; x++) cc.push(runsOf(g.map((r) => r[x])));
  const sols = solve(W, H, cr, cc, 2);
  const ok = sols.length === 1;
  if (!ok) bad++;
  console.log(`\n${ok ? "✓ UNIQUE  " : "✗ " + sols.length + "+ SOLS "}  ${c.label}  ${W}×${H}`);
  for (const r of c.pattern) console.log("   " + [...r].map((ch) => (ch === "#" ? "█" : "·")).join(" "));
}
console.log(`\n${candidates.length - bad}/${candidates.length} unique.`);
