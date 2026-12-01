import type { LevelState } from "./engine";
import { INK, SAND, type Brush } from "./levels";

export interface CoachStep {
  id: string;
  /** Shown in the coach card. */
  text: string;
  /** Shown when the player taps something outside the step. */
  nudge?: string;
  /** Brush this step must be performed with. */
  brush?: Brush;
  /** Cells the step wants the player to touch. */
  targets: number[];
  /** Value the targets must end up with before the step advances. */
  want?: number;
  /** When set, only the target cells accept input. */
  gate: boolean;
  /** Switch the brush for the player (false when the step is teaching the toolbar). */
  autoMode?: boolean;
}

/**
 * The tutorial runs on the first level (伞, 5×5):
 *   0 0 1 0 0   row [1]
 *   0 1 1 1 0   row [3]
 *   1 1 1 1 1   row [5]
 *   0 0 1 0 0   row [1]
 *   0 0 1 0 0   row [1]
 * Every step asks for one real move, so the player learns by drawing.
 */
export function buildTutorialSteps(levelId: string, width: number): CoachStep[] {
  if (levelId !== "ch1-1") return [];
  const at = (x: number, y: number) => y * width + x;
  const row = (y: number, from: number, to: number) => {
    const cells: number[] = [];
    for (let x = from; x <= to; x++) cells.push(at(x, y));
    return cells;
  };
  return [
    {
      id: "row-five",
      text: "行首的 5，是说这一整行都是墨。按住，从这头划到那头。",
      nudge: "用「落墨」，从高亮的那一格开始划过去。",
      brush: "ink",
      autoMode: true,
      targets: row(2, 0, 4),
      want: INK,
      gate: true,
    },
    {
      id: "first-sand",
      text: "这一列只有两格墨，都在下面——最上面这格必白。先切到「点沙」，再点它。",
      nudge: "先切到「点沙」，再点高亮的那一格。",
      brush: "sand",
      targets: [at(1, 0)],
      want: SAND,
      gate: true,
    },
    {
      id: "run-three",
      text: "这一行写 3：连着三格墨。落墨，把中间那三格填满。",
      nudge: "用「落墨」填中间那三格。",
      brush: "ink",
      autoMode: true,
      targets: row(1, 1, 3),
      want: INK,
      gate: true,
    },
    {
      id: "finish",
      text: "剩下的交给你：这一列写着 5，所以上面几行的墨都在中间。",
      brush: "ink",
      autoMode: true,
      targets: [],
      gate: false,
    },
  ];
}

export class Tutorial {
  index = 0;
  active = false;
  private readonly steps: CoachStep[];

  constructor(steps: CoachStep[]) {
    this.steps = steps;
  }

  get available(): boolean {
    return this.steps.length > 0;
  }

  start() {
    if (!this.steps.length) return;
    this.active = true;
    this.index = 0;
  }

  stop() {
    this.active = false;
  }

  get step(): CoachStep | null {
    return this.active ? this.steps[this.index] ?? null : null;
  }

  get position(): { index: number; total: number } {
    return { index: this.index, total: this.steps.length };
  }

  get isLast(): boolean {
    return this.index >= this.steps.length - 1;
  }

  get gated(): boolean {
    const step = this.step;
    return !!step && step.gate && step.targets.length > 0;
  }

  get targetCells(): number[] {
    const step = this.step;
    return step && step.gate ? step.targets : [];
  }

  acceptsCell(idx: number): boolean {
    const step = this.step;
    if (!step || !step.gate) return true;
    return step.targets.includes(idx);
  }

  /** True once the current step's cells hold the value it asked for. */
  satisfied(st: LevelState): boolean {
    const step = this.step;
    if (!step || step.want === undefined) return false;
    return step.targets.every((idx) => st.cells[idx] === step.want);
  }

  advance(): boolean {
    if (!this.active || this.isLast) return false;
    this.index++;
    return true;
  }
}
