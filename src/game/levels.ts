import raw from "./levels.json";

export const UNKNOWN = 0;
export const INK = 1;
export const SAND = 2;

export type Brush = "ink" | "sand" | "erase";

export interface Level {
  id: string;
  title: string;
  poem: string;
  note?: string;
  seal?: boolean;
  chapterId: string;
  chapterTitle: string;
  chapterSubtitle: string;
  chapterIndex: number;
  indexInChapter: number;
  order: number;
  width: number;
  height: number;
  solution: Uint8Array;
  rowClues: number[][];
  colClues: number[][];
  inkTotal: number;
}

export interface Chapter {
  id: string;
  title: string;
  subtitle: string;
  levels: Level[];
}

interface RawLevel {
  id: string;
  title: string;
  poem: string;
  note?: string;
  seal?: boolean;
  pattern: string[];
}

/** Run lengths of the truthy entries in a list of marks. */
export function runsFrom(marks: ArrayLike<number>): number[] {
  const runs: number[] = [];
  let n = 0;
  for (let i = 0; i < marks.length; i++) {
    if (marks[i]) n++;
    else if (n) {
      runs.push(n);
      n = 0;
    }
  }
  if (n) runs.push(n);
  return runs;
}

const rawChapters = (raw as unknown as { chapters: Array<{ id: string; title: string; subtitle: string; levels: RawLevel[] }> }).chapters;

export const CHAPTERS: Chapter[] = [];
export const LEVELS: Level[] = [];

rawChapters.forEach((ch, ci) => {
  const chapter: Chapter = { id: ch.id, title: ch.title, subtitle: ch.subtitle, levels: [] };
  ch.levels.forEach((rl, li) => {
    const height = rl.pattern.length;
    const width = rl.pattern[0].length;
    const solution = new Uint8Array(width * height);
    let inkTotal = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (rl.pattern[y][x] === "#") {
          solution[y * width + x] = INK;
          inkTotal++;
        }
      }
    }
    const rowClues: number[][] = [];
    for (let y = 0; y < height; y++) {
      const marks: number[] = [];
      for (let x = 0; x < width; x++) marks.push(solution[y * width + x]);
      rowClues.push(runsFrom(marks));
    }
    const colClues: number[][] = [];
    for (let x = 0; x < width; x++) {
      const marks: number[] = [];
      for (let y = 0; y < height; y++) marks.push(solution[y * width + x]);
      colClues.push(runsFrom(marks));
    }
    const level: Level = {
      id: rl.id,
      title: rl.title,
      poem: rl.poem,
      note: rl.note,
      seal: rl.seal,
      chapterId: ch.id,
      chapterTitle: ch.title,
      chapterSubtitle: ch.subtitle,
      chapterIndex: ci,
      indexInChapter: li,
      order: LEVELS.length,
      width,
      height,
      solution,
      rowClues,
      colClues,
      inkTotal,
    };
    chapter.levels.push(level);
    LEVELS.push(level);
  });
  CHAPTERS.push(chapter);
});

export function levelById(id: string): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}

export function nextLevelOf(id: string): Level | undefined {
  const l = levelById(id);
  return l ? LEVELS[l.order + 1] : undefined;
}

const NUMERALS = [
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
  "十",
  "十一",
  "十二",
  "十三",
  "十四",
];

export function chapterLabel(index: number): string {
  return NUMERALS[index] ?? String(index + 1);
}
