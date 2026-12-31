import { CONCEPTS, type ConceptId } from "../levels/concepts";
import type { Level, Mission } from "../levels/types";

export interface MissionStats {
  queries: number;
  errors: number;
  wrong: number;
  hints: number;
  seconds: number;
}

export interface SavedGame {
  version: 1;
  level: number;
  mission: number;
  /** How many missions of the whole game were already reached, counting from the first floor. */
  reached: number;
  finished: boolean;
  /** Only completed missions. Playing a floor again replaces its numbers. */
  done: Record<string, MissionStats>;
  /** Self-assessment of the "explain out loud" questions: true means it went well. */
  spoken: Record<string, boolean>;
  current: MissionStats;
}

export interface ConceptReport {
  id: ConceptId;
  label: string;
  tip: string;
  floor: string;
  learning: number | null;
  reviewing: number | null;
  overall: number;
}

export interface GameReport {
  score: number;
  completed: number;
  total: number;
  minutes: number;
  queries: number;
  hints: number;
  firstTry: number;
  spokenWell: number;
  spokenTotal: number;
  concepts: ConceptReport[];
  strengths: ConceptReport[];
  toReview: ConceptReport[];
}

const STORAGE_KEY = "sql-escape-room";
const KIND_WEIGHT: Record<Mission["kind"], number> = { lesson: 1, practice: 1.5, test: 2 };
const MINIMUM_SCORE = 20;
export const GOOD_SCORE = 85;
const HIGHLIGHTS = 3;

export function emptyStats(): MissionStats {
  return { queries: 0, errors: 0, wrong: 0, hints: 0, seconds: 0 };
}

export function newGame(level = 0): SavedGame {
  return { version: 1, level, mission: 0, reached: 0, finished: false, done: {}, spoken: {}, current: emptyStats() };
}

function isSavedGame(value: unknown): value is SavedGame {
  if (typeof value !== "object" || value === null) return false;
  const game = value as Partial<SavedGame>;
  return (
    game.version === 1 &&
    [game.level, game.mission, game.reached].every((entry) => Number.isInteger(entry) && Number(entry) >= 0) &&
    typeof game.done === "object" &&
    typeof game.spoken === "object" &&
    typeof game.current === "object"
  );
}

/** Null when there is nothing saved, or when the saved text cannot be used. */
export function loadGame(levels: Level[]): SavedGame | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return isSavedGame(parsed) && levels[parsed.level]?.missions[parsed.mission] ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGame(game: SavedGame): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
  } catch {
    // Private windows can refuse storage: the match goes on, it just is not remembered.
  }
}

export function missionScore(stats: MissionStats): number {
  return Math.max(MINIMUM_SCORE, 100 - 12 * stats.hints - 8 * stats.wrong - 4 * stats.errors);
}

function weightedAverage(entries: { score: number; weight: number }[]): number | null {
  const weight = entries.reduce((sum, entry) => sum + entry.weight, 0);
  if (weight === 0) return null;
  return Math.round(entries.reduce((sum, entry) => sum + entry.score * entry.weight, 0) / weight);
}

export function buildReport(levels: Level[], game: SavedGame): GameReport {
  const missions = levels.flatMap((level) => level.missions.map((mission) => ({ level, mission })));
  const played = missions.flatMap(({ level, mission }) => {
    const stats = game.done[mission.id];
    return stats ? [{ level, mission, stats, score: missionScore(stats), weight: KIND_WEIGHT[mission.kind] }] : [];
  });
  const concepts = (Object.keys(CONCEPTS) as ConceptId[]).flatMap((id): ConceptReport[] => {
    const learning = weightedAverage(played.filter(({ mission }) => mission.teaches.includes(id)));
    const reviewing = weightedAverage(played.filter(({ mission }) => mission.uses.includes(id)));
    const overall = weightedAverage(
      played.filter(({ mission }) => mission.teaches.includes(id) || mission.uses.includes(id)),
    );
    const origin = missions.find(({ mission }) => mission.teaches.includes(id));
    if (overall === null || !origin) return [];
    return [{ id, ...CONCEPTS[id], floor: `${origin.level.floor}, ${origin.level.room}`, learning, reviewing, overall }];
  });
  const byScore = [...concepts].sort((left, right) => right.overall - left.overall);
  const spoken = Object.values(game.spoken);
  return {
    score: weightedAverage(played) ?? 0,
    completed: played.length,
    total: missions.length,
    minutes: Math.round(played.reduce((sum, { stats }) => sum + stats.seconds, 0) / 60),
    queries: played.reduce((sum, { stats }) => sum + stats.queries, 0),
    hints: played.reduce((sum, { stats }) => sum + stats.hints, 0),
    firstTry: played.filter(({ stats }) => stats.wrong + stats.errors + stats.hints === 0).length,
    spokenWell: spoken.filter(Boolean).length,
    spokenTotal: spoken.length,
    concepts,
    strengths: byScore.filter((concept) => concept.overall >= GOOD_SCORE).slice(0, HIGHLIGHTS),
    toReview: byScore.filter((concept) => concept.overall < GOOD_SCORE).reverse().slice(0, HIGHLIGHTS),
  };
}
