import { isReadOnly, type LevelDatabase, type QueryResult } from "../db/level-database";
import { withoutStrings } from "../db/error-translator";
import { isExploration } from "../levels/helpers";
import type { Level, Mission, MissionGoal, StationName } from "../levels/types";
import { findMistake, findStateMistake, toObjects, withItemId } from "./answer-check";
import { emptyStats, type MissionStats, type SavedGame, saveGame } from "./progress";

export interface RunEffect {
  kind: "right" | "wrong" | "look" | "error";
  message: string;
  /** What to show in the terminal. */
  result: QueryResult | null;
  plan: { before: string; after: string } | null;
  /** Items of the room that the result points to, in the order of the rows. */
  lit: number[];
  /** True when the room should show the position of each item. */
  numbered: boolean;
}

export type MarkerTarget = StationName | "computer" | null;

const ATTEMPTS_BEFORE_TEST_HINTS = 3;

export class GameState {
  solved = false;
  boardRead = false;
  private expected: QueryResult[] = [];
  private hintsShown = 0;

  constructor(
    readonly levels: Level[],
    private readonly database: LevelDatabase,
    readonly saved: SavedGame,
  ) {}

  get level(): Level {
    const level = this.levels[this.saved.level];
    if (!level) throw new Error("Missing level");
    return level;
  }

  get mission(): Mission {
    const mission = this.level.missions[this.saved.mission];
    if (!mission) throw new Error("Missing mission");
    return mission;
  }

  get missionIndex(): number {
    return this.saved.mission;
  }

  get stats(): MissionStats {
    return this.saved.current;
  }

  /** Position of the current mission in the whole game. */
  get position(): number {
    return this.levels.slice(0, this.saved.level).reduce((sum, level) => sum + level.missions.length, 0) + this.saved.mission;
  }

  /** Missions whose page, clue and evidence the notebook can show. */
  get reachedMissions(): { level: Level; mission: Mission; done: boolean }[] {
    const reached = Math.max(this.saved.reached, this.position);
    return this.levels
      .flatMap((level) => level.missions.map((mission) => ({ level, mission })))
      .slice(0, reached + 1)
      .map((entry, index) => ({ ...entry, done: index < reached || this.saved.finished }));
  }

  get visibleClue(): string | null {
    return this.mission.clueOnBoard && !this.boardRead ? null : this.mission.clue;
  }

  get hints(): string[] {
    return this.mission.hints.slice(0, this.hintsShown);
  }

  /** How many wrong tries are left before a test gives hints; zero when hints are available. */
  get triesUntilHints(): number {
    if (this.mission.kind !== "test") return 0;
    return Math.max(0, ATTEMPTS_BEFORE_TEST_HINTS - this.stats.wrong - this.stats.errors);
  }

  get marker(): MarkerTarget {
    if (this.solved) return this.mission.goal.kind === "item" ? null : this.mission.goal.station;
    return this.mission.clueOnBoard && !this.boardRead ? "board" : "computer";
  }

  /** Builds the tables of the floor and keeps the right answers, which come from the solutions. */
  async enterLevel(): Promise<void> {
    await this.database.load(this.level, 0);
    const expected: QueryResult[] = [];
    for (const [index, mission] of this.level.missions.entries()) {
      if (mission.write) await this.database.load(this.level, index);
      const outcome = mission.write
        ? await this.database.write(mission.solutionSql, mission)
        : await this.database.read(mission.solutionSql);
      if (!outcome.ok) throw new Error(`Mission ${mission.id} has an invalid solution: ${outcome.message}`);
      expected.push("state" in outcome ? outcome.state : outcome.result);
    }
    this.expected = expected;
    await this.enterMission();
  }

  revealHint(): void {
    if (this.triesUntilHints > 0 || this.hintsShown >= this.mission.hints.length) return;
    this.hintsShown += 1;
    this.stats.hints += 1;
    saveGame(this.saved);
  }

  addTime(seconds: number): void {
    this.stats.seconds += seconds;
  }

  async run(sql: string): Promise<RunEffect> {
    const effect = this.mission.write && !isReadOnly(sql) ? await this.runScript(sql) : await this.runQuery(sql);
    // After the right answer, playing with the computer does not count against the player.
    if (!this.solved) {
      this.stats.queries += 1;
      if (effect.kind === "error") this.stats.errors += 1;
      if (effect.kind === "wrong") this.stats.wrong += 1;
    }
    if (effect.kind === "right") this.solved = true;
    saveGame(this.saved);
    return effect;
  }

  private async runQuery(sql: string): Promise<RunEffect> {
    const outcome = await this.database.read(sql);
    if (!outcome.ok) return { kind: "error", message: outcome.message, result: null, plan: null, lit: [], numbered: false };
    const result = withItemId(outcome.result, this.level);
    const upperSql = withoutStrings(sql).toUpperCase().replace(/\s+/g, " ");
    const shown = {
      result: outcome.result,
      plan: null,
      lit: this.litItems(result),
      numbered: /ORDER BY/.test(upperSql) && !/OVER ?\(/.test(upperSql),
    };
    if (this.mission.write) {
      return { ...shown, kind: "look", message: "Consultar aqui serve para olhar. Para cumprir o objetivo, use um comando que muda os dados." };
    }
    const mistake = findMistake(this.mission, this.expectedResult, result, sql);
    if (mistake === null) return { ...shown, kind: "right", message: this.mission.success };
    if (isExploration(upperSql) || /^ ?EXPLAIN/.test(upperSql)) {
      return { ...shown, kind: "look", message: "Assim você vê os dados como estão guardados. Agora monte a consulta do objetivo." };
    }
    return { ...shown, kind: "wrong", message: mistake };
  }

  private async runScript(sql: string): Promise<RunEffect> {
    const nothing = { plan: null, lit: [], numbered: false };
    const outcome = await this.database.write(sql, this.mission);
    if (!outcome.ok) return { ...nothing, kind: "error", message: outcome.message, result: null };
    const shown = { ...nothing, result: outcome.plan ? null : outcome.state, plan: outcome.plan };
    const mistake = findStateMistake(this.mission, this.expectedResult, outcome.state, sql);
    if (mistake !== null) return { ...shown, kind: "wrong", message: mistake };
    if (this.mission.write?.needsIndex && !/Index/.test(outcome.plan?.after ?? "")) {
      return { ...shown, kind: "wrong", message: "O comando rodou, mas a busca continua lendo a tabela inteira (Seq Scan). O índice precisa ser na coluna que aparece no WHERE da busca." };
    }
    const goal = this.mission.goal;
    return { ...shown, kind: "right", message: this.mission.success, lit: goal.kind === "item" ? goal.targets : [] };
  }

  private get expectedResult(): QueryResult {
    const expected = this.expected[this.saved.mission];
    if (!expected) throw new Error("Missing expected result");
    return expected;
  }

  private litItems(result: QueryResult): number[] {
    const column = this.mission.light;
    if (!column) return [];
    const lit = toObjects(result).flatMap((row) =>
      this.level.items.filter((item) => column in row && item.attributes[column] === row[column]).map((item) => item.id),
    );
    return [...new Set(lit)];
  }

  /** The goal of the mission, only when the query is already right. */
  get openGoal(): MissionGoal | null {
    return this.solved ? this.mission.goal : null;
  }

  /** Closes the current mission and moves on. False when there is no next mission in the game. */
  completeMission(): "mission" | "level" | "end" {
    this.saved.done[this.mission.id] = this.stats;
    this.saved.current = emptyStats();
    const next = this.saved.mission + 1;
    if (next < this.level.missions.length) {
      this.saved.mission = next;
    } else if (this.saved.level + 1 < this.levels.length) {
      this.saved.level += 1;
      this.saved.mission = 0;
    } else {
      this.saved.finished = true;
      saveGame(this.saved);
      return "end";
    }
    this.saved.reached = Math.max(this.saved.reached, this.position);
    saveGame(this.saved);
    return this.saved.mission === 0 ? "level" : "mission";
  }

  async enterMission(): Promise<void> {
    this.solved = false;
    this.boardRead = false;
    this.hintsShown = Math.min(this.stats.hints, this.mission.hints.length);
    await this.database.load(this.level, this.saved.mission);
  }

  /** Starts a floor from its first mission. The results of the floor are replaced as it is played. */
  goToLevel(index: number): void {
    this.saved.level = index;
    this.saved.mission = 0;
    this.saved.current = emptyStats();
    this.saved.reached = Math.max(this.saved.reached, this.position);
    saveGame(this.saved);
  }

  recordSpoken(missionId: string, wentWell: boolean): void {
    this.saved.spoken[missionId] = wentWell;
    saveGame(this.saved);
  }
}
