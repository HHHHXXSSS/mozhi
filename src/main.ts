import "./style.css";
import { CHAPTERS, LEVELS, chapterLabel, levelById, nextLevelOf, type Brush, type Level } from "./game/levels";
import { LevelState, type GameEvent } from "./game/engine";
import { Tutorial, buildTutorialSteps } from "./game/tutorial";
import { BoardRenderer, renderPainting } from "./game/render";
import { paintBackdrop, paintBrushRule, paintSeal } from "./game/paper";
import { Synth } from "./game/audio";
import { formatTime, loadSave, persist, recordLevel } from "./game/save";

type ScreenName = "home" | "select" | "play" | "gallery";

function el<T extends Element = HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`missing element: ${selector}`);
  return found;
}

const save = loadSave();
// drop records for levels that no longer exist, so counts stay honest
for (const id of Object.keys(save.levels)) {
  if (!levelById(id)) delete save.levels[id];
}
const synth = new Synth();
synth.enabled = save.settings.sound;

const backdrop = el<HTMLCanvasElement>("#backdrop");
const screenEls = Array.from(document.querySelectorAll<HTMLElement>(".screen"));
const board = el<HTMLCanvasElement>("#board");
const boardWrap = el("#board-wrap");
const cellLayer = el<HTMLElement>("#cell-layer");
const overlay = el("#overlay");
const renderer = new BoardRenderer(board);

const hudChapter = el("#hud-chapter");
const hudLevel = el("#hud-level");
const hudTime = el("#hud-time");
const hudNote = el("#hud-note");
const toastEl = el<HTMLElement>("#toast");
const hintCount = el("#hint-count");
const checkCount = el("#check-count");
const hintBtn = el<HTMLButtonElement>('[data-action="hint"]');
const checkBtn = el<HTMLButtonElement>('[data-action="check"]');
const undoBtn = el<HTMLButtonElement>('[data-action="undo"]');
const resetBtn = el<HTMLButtonElement>('[data-action="reset"]');
const coach = el<HTMLElement>("#coach");
const coachText = el<HTMLElement>("#coach-text");
const coachStep = el<HTMLElement>("#coach-step");
const homeProgress = el("#home-progress");
const continueBtn = el<HTMLButtonElement>("#continue-btn");
const soundGlyph = el("#sound-glyph");
const soundBtn = el<HTMLButtonElement>('[data-action="sound"]');
const chapterList = el("#chapter-list");
const selectNote = el("#select-note");
const galleryGrid = el("#gallery-grid");
const galleryNote = el("#gallery-note");
const revealTitle = el("#reveal-title");
const revealPoem = el("#reveal-poem");
const revealRating = el("#reveal-rating");
const revealTime = el("#reveal-time");
const revealWrong = el("#reveal-wrong");
const revealArt = el<HTMLCanvasElement>("#reveal-art");
const revealSeal = el<HTMLCanvasElement>("[data-seal-reveal]");
const revealNext = el<HTMLButtonElement>("#reveal-next");

const app = {
  screen: "home" as ScreenName,
  level: null as LevelState | null,
  mode: "ink" as Brush,
  hover: -1,
  dragging: false,
  strokeFrom: -1,
  lastIdx: -1,
  lastError: "" as string,
};

let dirty = true;
let noteUntil = 0;
let lastSound = 0;
let nudgeUntil = 0;
let tutor = new Tutorial([]);

/* ------------------------------------------------------------------ helpers */

const isDone = (id: string) => !!save.levels[id];

function isUnlocked(id: string): boolean {
  if (isDone(id)) return true;
  const index = LEVELS.findIndex((l) => l.id === id);
  if (index <= 0) return true;
  return isDone(LEVELS[index - 1].id);
}

function firstOpenLevel(): Level {
  return LEVELS.find((l) => !isDone(l.id)) ?? LEVELS[0];
}

function maxHints(level: Level): number {
  return level.width <= 5 ? 2 : 3;
}

function maxChecks(level: Level): number {
  return level.width <= 5 ? 2 : 3;
}

function hintsLeft(): number {
  const st = app.level;
  if (!st) return 0;
  return Math.max(0, maxHints(st.level) - st.hintsUsed);
}

function checksLeft(): number {
  const st = app.level;
  if (!st) return 0;
  return Math.max(0, maxChecks(st.level) - st.checksUsed);
}

/** No live error hints on the board, so the rating rewards solving unaided. */
function ratingFor(hints: number, checks: number): { label: string; color: string } {
  if (hints === 0 && checks === 0) return { label: "完璧", color: "var(--gold)" };
  if (checks === 0) return { label: "清墨", color: "var(--ink-2)" };
  return { label: "成画", color: "var(--ink-3)" };
}

function repaintDecor() {
  paintBackdrop(backdrop, app.screen === "home" ? "home" : "app");
  document.querySelectorAll<HTMLCanvasElement>("[data-rule]").forEach((c) => paintBrushRule(c));
  document.querySelectorAll<HTMLCanvasElement>("[data-seal]").forEach((c) => paintSeal(c, ["墨", "织"]));
}

/* ------------------------------------------------------------------ screens */

function showScreen(name: ScreenName) {
  app.screen = name;
  if (name !== "play") overlay.hidden = true;
  for (const s of screenEls) s.classList.toggle("is-active", s.dataset.screen === name);
  if (name === "home") updateHome();
  if (name === "select") renderChapterList();
  if (name === "gallery") renderGallery();
  if (name !== "play" && app.level) app.level.running = false;
  if (name === "play" && app.level) app.level.running = true;
  repaintDecor();
  if (name === "play") {
    requestAnimationFrame(() => {
      renderer.resize();
      dirty = true;
    });
  }
}

function updateHome() {
  const count = Object.keys(save.levels).length;
  homeProgress.textContent = `已完 ${count} / ${LEVELS.length}`;
  continueBtn.textContent = count >= LEVELS.length ? "再品" : "起笔";
  soundGlyph.textContent = save.settings.sound ? "音" : "静";
  soundBtn.classList.toggle("is-off", !save.settings.sound);
}

function renderChapterList() {
  const current = LEVELS.find((l) => !isDone(l.id))?.id;
  const frag = document.createDocumentFragment();
  for (const ch of CHAPTERS) {
    const doneCount = ch.levels.filter((l) => isDone(l.id)).length;
    const wrap = document.createElement("section");
    wrap.className = "chapter";
    wrap.innerHTML = `
      <div class="chapter-head">
        <span class="chapter-label">${chapterLabel(ch.levels[0].chapterIndex)}</span>
        <div>
          <h3>${ch.title}</h3>
          <p class="chapter-sub">${ch.subtitle}</p>
        </div>
        <span class="chapter-count">${doneCount} / ${ch.levels.length}</span>
      </div>
      <div class="level-grid"></div>`;
    const grid = wrap.querySelector(".level-grid")!;
    for (const lv of ch.levels) {
      const finished = isDone(lv.id);
      const unlocked = isUnlocked(lv.id);
      const chip = document.createElement("button");
      chip.className = [
        "level-chip",
        finished ? "is-done" : "",
        unlocked ? "" : "is-locked",
        lv.id === current ? "is-current" : "",
      ]
        .filter(Boolean)
        .join(" ");
      chip.dataset.level = lv.id;
      chip.dataset.testid = `level-${lv.id}`;
      chip.disabled = !unlocked;
      chip.innerHTML = `<span class="chip-no">${chapterLabel(lv.indexInChapter)}</span><span class="chip-title">${
        unlocked ? lv.title : "未启"
      }</span>`;
      grid.appendChild(chip);
    }
    frag.appendChild(wrap);
  }
  chapterList.replaceChildren(frag);
  selectNote.textContent = `${Object.keys(save.levels).length} / ${LEVELS.length}`;
  const currentChip = chapterList.querySelector(".level-chip.is-current");
  if (currentChip) currentChip.scrollIntoView({ block: "center" });
}

function renderGallery() {
  const finished = LEVELS.filter((l) => isDone(l.id));
  galleryNote.textContent = `${finished.length} 幅`;
  if (!finished.length) {
    const empty = document.createElement("p");
    empty.className = "gallery-empty";
    empty.textContent = "尚无画作。起笔之后，画谱会一页页厚起来。";
    galleryGrid.replaceChildren(empty);
    return;
  }
  const canvases: Array<[HTMLCanvasElement, Level]> = [];
  const frag = document.createDocumentFragment();
  for (const lv of finished) {
    const rec = save.levels[lv.id];
    const card = document.createElement("div");
    card.className = "gallery-card";
    const cv = document.createElement("canvas");
    const meta = document.createElement("div");
    meta.className = "gallery-meta";
    meta.innerHTML = `<span class="gallery-title">${lv.title}</span><span>${ratingFor(rec.hints, rec.checks ?? 0).label}</span>`;
    const poem = document.createElement("p");
    poem.className = "chapter-sub";
    poem.textContent = lv.poem;
    card.append(cv, meta, poem);
    frag.appendChild(card);
    canvases.push([cv, lv]);
  }
  galleryGrid.replaceChildren(frag);
  requestAnimationFrame(() => canvases.forEach(([cv, lv]) => renderPainting(cv, lv)));
}

/* ------------------------------------------------------------------ gameplay */

function setMode(mode: Brush) {
  app.mode = mode;
  document.querySelectorAll<HTMLElement>("[data-mode]").forEach((b) => {
    b.classList.toggle("is-on", b.dataset.mode === mode);
  });
}

function updateTools() {
  const st = app.level;
  const locked = tutor.active;
  undoBtn.disabled = locked || !st || !st.canUndo();
  resetBtn.disabled = locked;
  const left = hintsLeft();
  hintCount.textContent = String(left);
  hintBtn.disabled = locked || !st || left <= 0 || st.solved;
  const checks = checksLeft();
  checkCount.textContent = String(checks);
  checkBtn.disabled = locked || !st || checks <= 0 || st.solved;
}

let toastUntil = 0;

function showToast(text: string, ms = 2600) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  toastEl.classList.remove("is-quiet");
  toastUntil = performance.now() + ms;
  if (!text.startsWith("此局无误")) toastEl.classList.add("is-alert");
  else toastEl.classList.remove("is-alert");
}

/* ------------------------------------------------------------ tutorial UI */

function syncCoach() {
  const step = tutor.step;
  if (!step) {
    coach.hidden = true;
    coach.classList.remove("is-nudge");
    return;
  }
  const pos = tutor.position;
  coach.hidden = false;
  coachStep.textContent = `${chapterLabel(pos.index)} / ${chapterLabel(Math.max(0, pos.total - 1))}`;
  coachText.textContent = step.text;
  coach.classList.remove("is-nudge");
  nudgeUntil = 0;
  if (step.brush && step.autoMode) setMode(step.brush);
  updateTools();
}

function restoreCoach() {
  const step = tutor.step;
  if (!step) return;
  coachText.textContent = step.text;
  coach.classList.remove("is-nudge");
}

function nudgeTutorial(message?: string) {
  if (!message) return;
  coachText.textContent = message;
  coach.classList.add("is-nudge");
  nudgeUntil = performance.now() + 1900;
}

function tutorialCheck() {
  const st = app.level;
  if (!tutor.active || !st) return;
  if (!tutor.satisfied(st)) return;
  if (!tutor.advance()) return;
  syncCoach();
  dirty = true;
}

function finishTutorial(markDone = true) {
  if (!tutor.active) return;
  tutor.stop();
  coach.hidden = true;
  coach.classList.remove("is-nudge");
  nudgeUntil = 0;
  if (markDone && !save.tutorialDone) {
    save.tutorialDone = true;
    persist(save);
  }
  updateTools();
  dirty = true;
}

function hideNote() {
  if (hudNote.hidden || hudNote.classList.contains("is-faded")) return;
  hudNote.classList.add("is-faded");
}

function startLevel(level: Level, options: { tutorial?: boolean } = {}) {
  const st = new LevelState(level);
  st.autoSand = save.settings.autoSand;
  st.onEvent = onGameEvent;
  app.level = st;
  app.hover = -1;
  app.dragging = false;
  renderer.setLevel(level);
  tutor = new Tutorial(options.tutorial ? buildTutorialSteps(level.id, level.width) : []);
  if (tutor.available) tutor.start();
  hudChapter.textContent = `${chapterLabel(level.chapterIndex)} · ${level.chapterTitle}`;
  hudLevel.textContent = level.title;
  hudTime.textContent = "00:00";
  toastEl.hidden = true;
  setMode("ink");
  updateTools();
  if (!tutor.active && level.note) {
    hudNote.textContent = level.note;
    hudNote.hidden = false;
    hudNote.classList.remove("is-faded");
    noteUntil = performance.now() + 9000;
  } else {
    hudNote.hidden = true;
    hudNote.classList.remove("is-faded");
  }
  syncCoach();
  overlay.hidden = true;
  showScreen("play");
  dirty = true;
}

function onGameEvent(event: GameEvent, payload?: unknown) {
  const now = performance.now();
  switch (event) {
    case "ink":
      if (now - lastSound > 55) {
        synth.ink();
        lastSound = now;
      }
      dirty = true;
      hideNote();
      break;
    case "sand":
      if (now - lastSound > 55) {
        synth.sand();
        lastSound = now;
      }
      dirty = true;
      hideNote();
      break;
    case "erase":
      synth.erase();
      dirty = true;
      break;
    case "check":
      synth.hint();
      dirty = true;
      break;
    case "satisfied":
      if (now - lastSound > 130) {
        synth.lineDone();
        lastSound = now;
      }
      break;
    case "hint":
      synth.hint();
      break;
    case "reset":
      dirty = true;
      updateTools();
      break;
    case "win":
      onWin();
      break;
  }
  if (event === "ink" || event === "sand" || event === "erase" || event === "hint" || event === "check") {
    updateTools();
    dirty = true;
    if (payload && Array.isArray(payload) && payload.length) dirty = true;
  }
}

function onWin() {
  const st = app.level;
  if (!st) return;
  if (tutor.active) finishTutorial();
  recordLevel(save, st.level.id, {
    ms: Math.round(st.elapsedMs),
    wrong: st.wrongCount,
    hints: st.hintsUsed,
    checks: st.checksUsed,
  });
  persist(save);
  updateTools();
}

function showReveal(st: LevelState) {
  const level = st.level;
  revealTitle.textContent = level.title;
  revealPoem.textContent = level.poem;
  const rating = ratingFor(st.hintsUsed, st.checksUsed);
  revealRating.textContent = rating.label;
  revealRating.style.color = rating.color;
  revealTime.textContent = formatTime(st.elapsedMs);
  revealWrong.textContent = `误笔 ${st.wrongCount}`;
  const next = nextLevelOf(level.id);
  revealNext.textContent = next ? "下一幅" : "圆满";
  revealNext.disabled = !next;
  revealNext.dataset.nextLevel = next?.id ?? "";
  overlay.hidden = false;
  try {
    renderPainting(revealArt, level);
    paintSeal(revealSeal, ["墨", "织"]);
  } catch (error) {
    app.lastError = String(error);
    console.error("reveal paint failed", error);
  }
  synth.win();
}

/* ------------------------------------------------------------------ input */

let cellSignature = "";

function rebuildCells() {
  const st = app.level;
  const info = renderer.layoutInfo();
  if (!st || !info) return;
  const frag = document.createDocumentFragment();
  const total = info.width * info.height;
  for (let i = 0; i < total; i++) {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.dataset.idx = String(i);
    cell.dataset.testid = `cell-${i}`;
    cell.setAttribute("role", "gridcell");
    frag.appendChild(cell);
  }
  cellLayer.replaceChildren(frag);
  cellLayer.style.gridTemplateColumns = `repeat(${info.width}, 1fr)`;
  cellLayer.dataset.boardLevel = st.level.id;
}

function positionCells() {
  const info = renderer.layoutInfo();
  if (!info) return;
  const cr = board.getBoundingClientRect();
  const wr = boardWrap.getBoundingClientRect();
  cellLayer.style.left = `${cr.left - wr.left + info.gridX}px`;
  cellLayer.style.top = `${cr.top - wr.top + info.gridY}px`;
  cellLayer.style.width = `${info.cell * info.width}px`;
  cellLayer.style.height = `${info.cell * info.height}px`;
}

/** Keeps the testable cell grid aligned with the canvas board. */
function syncCells() {
  const st = app.level;
  const info = renderer.layoutInfo();
  if (!st || !info || app.screen !== "play") return;
  const sig = `${st.level.id}:${info.cell.toFixed(2)}:${info.gridX.toFixed(2)}:${info.gridY.toFixed(2)}:${cellLayer.dataset.boardLevel ?? ""}`;
  if (sig === cellSignature) return;
  cellSignature = sig;
  if (cellLayer.dataset.boardLevel !== st.level.id) rebuildCells();
  positionCells();
}

function cellIndexAt(clientX: number, clientY: number): number {
  const under = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
  const cell = under?.closest<HTMLElement>(".cell");
  return cell ? Number(cell.dataset.idx) : -1;
}

function strokeTo(from: number, to: number) {
  const st = app.level;
  if (!st) return;
  const W = st.level.width;
  const allowed = (idx: number) => !tutor.gated || tutor.acceptsCell(idx);
  const fy = Math.floor(from / W);
  const fx = from % W;
  const ty = Math.floor(to / W);
  const tx = to % W;
  if (fy === ty) {
    const step = tx > fx ? 1 : -1;
    for (let x = fx + step; x !== tx + step; x += step) {
      const idx = fy * W + x;
      if (allowed(idx)) st.paint(idx);
    }
  } else if (fx === tx) {
    const step = ty > fy ? 1 : -1;
    for (let y = fy + step; y !== ty + step; y += step) {
      const idx = y * W + tx;
      if (allowed(idx)) st.paint(idx);
    }
  }
}

cellLayer.addEventListener("pointerdown", (e) => {
  const st = app.level;
  if (app.screen !== "play" || !st || st.solved) return;
  const target = (e.target as HTMLElement).closest<HTMLElement>(".cell");
  if (!target) return;
  const idx = Number(target.dataset.idx);
  synth.unlock();
  app.hover = idx;
  dirty = true;
  const coachStep = tutor.step;
  if (coachStep?.gate) {
    if (e.button === 2 || (coachStep.brush && app.mode !== coachStep.brush)) {
      nudgeTutorial(coachStep.nudge);
      return;
    }
    if (!tutor.acceptsCell(idx)) {
      nudgeTutorial(coachStep.nudge);
      return;
    }
  }
  e.preventDefault();
  try {
    cellLayer.setPointerCapture(e.pointerId);
  } catch {
    /* capture is best-effort */
  }
  app.dragging = true;
  app.strokeFrom = idx;
  app.lastIdx = idx;
  const brush: Brush = e.button === 2 ? "erase" : app.mode;
  st.beginStroke(idx, brush);
  st.paint(idx);
});

window.addEventListener("pointermove", (e) => {
  const st = app.level;
  if (!st || app.screen !== "play") return;
  const idx = cellIndexAt(e.clientX, e.clientY);
  if (idx !== app.hover) {
    app.hover = idx;
    dirty = true;
  }
  if (!app.dragging || idx < 0 || idx === app.lastIdx) return;
  strokeTo(app.lastIdx, idx);
  app.lastIdx = idx;
  dirty = true;
});

function endPointer() {
  if (!app.dragging) return;
  app.dragging = false;
  app.level?.endStroke();
  updateTools();
  tutorialCheck();
  dirty = true;
}

window.addEventListener("pointerup", endPointer);
window.addEventListener("pointercancel", endPointer);
cellLayer.addEventListener("contextmenu", (e) => e.preventDefault());

function handleAction(action: string) {
  if (tutor.active && (action === "undo" || action === "hint" || action === "reset" || action === "check")) {
    nudgeTutorial(tutor.step?.nudge ?? "先按教程做完这一步，之后随时可用。");
    return;
  }
  switch (action) {
    case "continue": {
      const level = firstOpenLevel();
      startLevel(level, { tutorial: !save.tutorialDone && level.id === "ch1-1" });
      break;
    }
    case "tutorial": {
      const level = levelById("ch1-1");
      if (level) startLevel(level, { tutorial: true });
      break;
    }
    case "skip-tutorial":
      finishTutorial();
      break;
    case "select":
      showScreen("select");
      break;
    case "gallery":
      showScreen("gallery");
      break;
    case "home":
      showScreen("home");
      break;
    case "back":
      showScreen("select");
      break;
    case "sound": {
      save.settings.sound = !save.settings.sound;
      synth.enabled = save.settings.sound;
      persist(save);
      updateHome();
      if (save.settings.sound) {
        synth.unlock();
        synth.ui();
      }
      break;
    }
    case "undo": {
      if (app.level?.undo()) {
        synth.erase();
        updateTools();
        dirty = true;
      }
      break;
    }
    case "hint": {
      if (app.level && hintsLeft() > 0) app.level.hint();
      break;
    }
    case "check": {
      const st = app.level;
      if (!st || checksLeft() <= 0) break;
      const bad = st.check();
      showToast(bad.length ? `此处 ${bad.length} 处笔误，已用朱砂圈出` : "此局无误，继续落墨");
      updateTools();
      dirty = true;
      break;
    }
    case "reset": {
      if (!app.level) break;
      app.level.reset();
      updateTools();
      dirty = true;
      break;
    }
    case "next": {
      const id = revealNext.dataset.nextLevel;
      if (id) {
        const level = levelById(id);
        if (level) startLevel(level);
      }
      break;
    }
    case "reveal-select":
      overlay.hidden = true;
      showScreen("select");
      break;
  }
}

document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement | null;
  if (!target) return;
  synth.unlock();
  const levelChip = target.closest<HTMLElement>("[data-level]");
  if (levelChip?.dataset.level) {
    const level = levelById(levelChip.dataset.level);
    if (level && isUnlocked(level.id)) {
      synth.ui();
      startLevel(level, { tutorial: !save.tutorialDone && level.id === "ch1-1" });
    }
    return;
  }
  const modeBtn = target.closest<HTMLElement>("[data-mode]");
  if (modeBtn?.dataset.mode) {
    setMode(modeBtn.dataset.mode as Brush);
    synth.ui();
    return;
  }
  const actionEl = target.closest<HTMLElement>("[data-action]");
  if (actionEl?.dataset.action) {
    if (actionEl === soundBtn && !save.settings.sound) {
      // toggling back on: unlock happens above already
    } else {
      synth.ui();
    }
    handleAction(actionEl.dataset.action);
  }
});

window.addEventListener("keydown", (e) => {
  if (app.screen !== "play" || !app.level) {
    if (e.key === "Escape" && app.screen !== "home") showScreen("home");
    return;
  }
  if (!overlay.hidden) return;
  const key = e.key.toLowerCase();
  if (key === "1") setMode("ink");
  else if (key === "2") setMode("sand");
  else if (key === "z") handleAction("undo");
  else if (key === "h") handleAction("hint");
  else if (key === "c") handleAction("check");
  else if (key === "r") handleAction("reset");
  else if (e.key === "Escape") handleAction("back");
});

/* ------------------------------------------------------------------ loop */

let lastFrame = performance.now();
let lastTimerText = "";

function frame(now: number) {
  const dt = Math.min(120, now - lastFrame);
  lastFrame = now;
  const st = app.level;
  if (app.screen === "play" && st) {
    st.tick(dt);
    if (st.solved && !st.overlayShown) {
      dirty = true;
      if (now - st.solvedAt > 620) {
        st.overlayShown = true;
        showReveal(st);
      }
    }
    if (tutor.active && tutor.gated) dirty = true;
    if (st.errorAt.size > 0) dirty = true;
    if (toastUntil && now > toastUntil) {
      toastUntil = 0;
      toastEl.hidden = true;
    }
    if (nudgeUntil && now > nudgeUntil) {
      nudgeUntil = 0;
      restoreCoach();
    }
    if (dirty) {
      renderer.render(st, now, app.hover, tutor.active ? tutor.targetCells : []);
      dirty = false;
      syncCells();
    }
    const text = formatTime(st.elapsedMs);
    if (text !== lastTimerText) {
      lastTimerText = text;
      hudTime.textContent = text;
    }
  }
  if (!hudNote.hidden && !hudNote.classList.contains("is-faded") && now > noteUntil) hideNote();
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ boot */

function syncAppHeight() {
  document.documentElement.style.setProperty("--app-h", window.innerHeight + "px");
}

function onResize() {
  syncAppHeight();
  repaintDecor();
  if (app.screen === "play") {
    renderer.resize();
    dirty = true;
  }
}

let resizeTimer = 0;
window.addEventListener("error", (event) => {
  app.lastError = String(event.message);
});
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(onResize, 120);
});

if (typeof ResizeObserver !== "undefined") {
  const ro = new ResizeObserver(() => {
    if (app.screen === "play") {
      renderer.resize();
      dirty = true;
    }
  });
  ro.observe(boardWrap);
}

// Test bridge: only used by automated playtesting, never by normal play.
declare global {
  interface Window {
    __OHMYGAME_PLAYTEST__?: {
      snapshot: () => unknown;
      reset: () => void;
      step: (ms: number) => void;
    };
  }
}

window.__OHMYGAME_PLAYTEST__ = {
  snapshot: () => {
    const st = app.level;
    const layout = renderer.layoutInfo();
    return {
      screen: app.screen,
      overlay: !overlay.hidden,
      level: st
        ? {
            id: st.level.id,
            title: st.level.title,
            width: st.level.width,
            height: st.level.height,
            solved: st.solved,
            wrong: st.wrongCount,
            hints: st.hintsUsed,
            hintsLeft: hintsLeft(),
            checks: st.checksUsed,
            checksLeft: checksLeft(),
            marked: st.errorAt.size,
            toast: toastEl.hidden ? "" : toastEl.textContent,
            elapsed: Math.round(st.elapsedMs),
            cells: Array.from(st.cells).join(""),
            solution: Array.from(st.level.solution).join(""),
            board: layout,
          }
        : null,
      tutorial: tutor.active ? { step: tutor.index, total: tutor.position.total, text: tutor.step?.text ?? "" } : null,
      rating: overlay.hidden ? "" : revealRating.textContent ?? "",
      done: Object.keys(save.levels).length,
      total: LEVELS.length,
      error: app.lastError,
    };
  },
  reset: () => {
    app.level?.reset();
    updateTools();
    dirty = true;
  },
  step: (ms: number) => {
    const st = app.level;
    if (!st) return;
    st.elapsedMs += ms;
    if (st.solved) st.solvedAt -= ms;
    dirty = true;
  },
};

syncAppHeight();
showScreen("home");
requestAnimationFrame(frame);

// Dev shortcuts for checking a level's layout: ?lv=ch3-4, plus ?tutorial=1 to force the guide
const params = new URLSearchParams(location.search);
const requestedLevel = params.get("lv");
if (requestedLevel) {
  const level = levelById(requestedLevel);
  if (level) startLevel(level, { tutorial: params.get("tutorial") === "1" });
}
