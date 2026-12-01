export interface LevelRecord {
  ms: number;
  wrong: number;
  hints: number;
  checks?: number;
}

export interface Settings {
  sound: boolean;
  autoSand: boolean;
}

export interface SaveData {
  v: number;
  levels: Record<string, LevelRecord>;
  settings: Settings;
  tutorialDone?: boolean;
}

const KEY = "mo-zhi-save-v1";

const EMPTY: SaveData = {
  v: 1,
  levels: {},
  settings: { sound: true, autoSand: true },
  tutorialDone: false,
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(EMPTY);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const levels: Record<string, LevelRecord> = {};
    if (parsed.levels && typeof parsed.levels === "object") {
      for (const [id, rec] of Object.entries(parsed.levels)) {
        const r = rec as Partial<LevelRecord>;
        if (typeof r?.ms === "number") {
          levels[id] = {
            ms: r.ms,
            wrong: typeof r.wrong === "number" ? r.wrong : 0,
            hints: typeof r.hints === "number" ? r.hints : 0,
            checks: typeof r.checks === "number" ? r.checks : 0,
          };
        }
      }
    }
    return {
      v: 1,
      levels,
      settings: {
        sound: parsed.settings?.sound !== false,
        autoSand: parsed.settings?.autoSand !== false,
      },
      tutorialDone: parsed.tutorialDone === true,
    };
  } catch {
    return structuredClone(EMPTY);
  }
}

export function persist(save: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage may be unavailable; the run still works */
  }
}

export function recordLevel(save: SaveData, id: string, rec: LevelRecord) {
  const prev = save.levels[id];
  if (!prev) {
    save.levels[id] = rec;
    return;
  }
  save.levels[id] = {
    ms: Math.min(prev.ms, rec.ms),
    wrong: Math.min(prev.wrong, rec.wrong),
    hints: Math.min(prev.hints, rec.hints),
    checks: Math.min(prev.checks ?? 0, rec.checks ?? 0),
  };
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
