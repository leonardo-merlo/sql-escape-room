import type { ConceptId } from "./concepts";

export type CellValue = string | number | boolean | null;
export type TableRow = Record<string, CellValue>;

export interface ColumnInfo {
  name: string;
  /** Postgres type, such as "integer", "text", "date" or "time". */
  type: string;
  meaning: string;
  nullable?: boolean;
}

export interface TableInfo {
  name: string;
  meaning: string;
  columns: ColumnInfo[];
  rows: TableRow[];
  /** Column used as primary key, when the table needs one. */
  primaryKey?: string;
}

/** Something that stands in the room and lights up when a query returns it. */
export interface RoomItem {
  id: number;
  title: string;
  subtitle: string;
  color: number;
  attributes: TableRow;
}

/** What a check can look at. Row keys are the returned column names, in lower case. */
export interface CheckContext {
  rows: TableRow[];
  /** The query in upper case, without comments and without quoted texts. */
  sql: string;
}

/** Explains one specific mistake. The first check whose test is true gives the message. */
export interface MistakeCheck {
  test: (context: CheckContext) => boolean;
  message: string;
}

export type StationName = "table" | "board" | "door" | "marta";

/** What the player must do in the room once the query is right. */
export type MissionGoal =
  | { kind: "station"; station: StationName; label: string }
  | { kind: "item"; targets: number[]; wrongMessage: string; specialMessages?: Record<number, string> }
  | { kind: "code"; station: StationName; code: string; label: string; instruction: string }
  | { kind: "confront"; station: StationName; label: string };

export interface NotebookPage {
  command: string;
  summary: string;
  details: string[];
  exampleIntro: string;
  exampleSql: string;
  exampleResult: string;
  interview: string;
}

export interface StoryNote {
  title: string;
  paragraphs: string[];
  /** One line kept in the "Caso" tab, so the player can remember it later. */
  evidence: string;
}

export interface SpokenQuestion {
  question: string;
  answer: string;
}

/** Missions that change data run as a script, and the final state of the tables is compared. */
export interface WriteRules {
  verifySql: string;
  /** How many times the script runs in a row, to test repeated deliveries. */
  runs?: number;
  /** When true, the plan of verifySql must use an index. */
  needsIndex?: boolean;
}

export interface Mission {
  id: string;
  kind: "lesson" | "practice" | "test";
  title: string;
  objective: string;
  clue: string | null;
  /** When true, the clue only shows up after the player reads the board. */
  clueOnBoard?: boolean;
  teaches: ConceptId[];
  uses: ConceptId[];
  tables: string[];
  starterSql: string;
  /** Spoiler: runs at startup, and the player's result is compared to its result. */
  solutionSql: string;
  /** True when the order of the rows is part of the answer. */
  ordered?: boolean;
  /** Plain name of each column the answer needs, used when one is missing. */
  answerColumns: Record<string, string>;
  checks: MistakeCheck[];
  /** Extra SQL that runs after the tables are created, for big generated tables. */
  setupSql?: string;
  write?: WriteRules;
  /** Which item attribute the returned column of the same name points to. */
  light: string | null;
  success: string;
  goal: MissionGoal;
  hints: string[];
  page: NotebookPage | null;
  found: StoryNote;
  explain?: SpokenQuestion;
}

export type ItemStyle = "drawer" | "locker" | "safe" | "box" | "monitor" | "rack";
export type FloorStyle = "wood" | "parquet" | "carpet" | "tile" | "stone" | "plates";

export interface Person {
  name: string;
  role: string;
}

export interface Level {
  id: string;
  floor: string;
  room: string;
  question: string;
  /** Short reminder of the story so far. */
  recap: string[];
  scene: string[];
  people: Person[];
  tables: TableInfo[];
  /** Table whose rows are the items, used to recognise an item even without its id. */
  itemTable?: string;
  items: RoomItem[];
  itemStyle: ItemStyle;
  missions: Mission[];
}

export interface ConfrontationRound {
  claim: string;
  options: { text: string; correct: boolean; reply: string }[];
}
