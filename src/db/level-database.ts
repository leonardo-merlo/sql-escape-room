import { PGlite, type Results } from "@electric-sql/pglite";
import type { CellValue, Level, Mission, TableInfo } from "../levels/types";
import { translateError } from "./error-translator";

export interface QueryResult {
  fields: string[];
  rows: CellValue[][];
}

export type QueryOutcome = { ok: true; result: QueryResult } | { ok: false; message: string };

export type ScriptOutcome =
  | { ok: true; state: QueryResult; plan: { before: string; after: string } | null }
  | { ok: false; message: string };

const asText = (value: string): string => value;
const DATE = 1082;
const TIME = 1083;
const TIMESTAMP = 1114;
const INTERVAL = 1186;
const BIG_INTEGER = 20;
const NUMERIC = 1700;
const PARSERS = {
  [DATE]: asText,
  [TIME]: (value: string): string => value.slice(0, 5),
  [TIMESTAMP]: asText,
  [INTERVAL]: asText,
  [BIG_INTEGER]: Number,
  [NUMERIC]: Number,
};

function toCell(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") return value;
  return String(value);
}

function toResult(raw: Results<unknown[]>): QueryResult {
  return { fields: raw.fields.map((field) => field.name), rows: raw.rows.map((row) => row.map(toCell)) };
}

function literal(value: CellValue): string {
  if (value === null) return "NULL";
  return typeof value === "string" ? `'${value.replace(/'/g, "''")}'` : String(value);
}

function createTableSql(table: TableInfo): string {
  const columns = table.columns.map((column) => `${column.name} ${column.type}${column.nullable ? "" : " NOT NULL"}`);
  if (table.primaryKey) columns.push(`PRIMARY KEY (${table.primaryKey})`);
  const names = table.columns.map((column) => column.name);
  const values = table.rows.map((row) => `(${names.map((name) => literal(row[name] ?? null)).join(", ")})`);
  const insert = values.length > 0 ? `INSERT INTO ${table.name} (${names.join(", ")}) VALUES ${values.join(", ")};` : "";
  return `CREATE TABLE ${table.name} (${columns.join(", ")}); ${insert}`;
}

/** Read-only statements never go through the write path, even in missions that change data. */
export function isReadOnly(sql: string): boolean {
  return /^\s*(select|with|explain|table|show)\b/i.test(sql.replace(/--.*$/gm, ""));
}

function isEmpty(sql: string): boolean {
  return sql.replace(/--.*$/gm, "").replace(/;/g, "").trim() === "";
}

export class LevelDatabase {
  private level: Level | null = null;
  private missionIndex = 0;

  private constructor(private readonly db: PGlite) {}

  static async create(): Promise<LevelDatabase> {
    return new LevelDatabase(await PGlite.create({ parsers: PARSERS }));
  }

  /** Rebuilds every table as it should be when the given mission starts. */
  async load(level: Level, missionIndex: number): Promise<void> {
    this.level = level;
    this.missionIndex = missionIndex;
    await this.db.exec("ROLLBACK");
    await this.db.exec("DISCARD ALL");
    const earlierChanges = level.missions
      .slice(0, missionIndex)
      .filter((mission) => mission.write)
      .map((mission) => `${mission.solutionSql};`);
    await this.db.exec(
      [
        "DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
        ...level.tables.map(createTableSql),
        level.missions[missionIndex]?.setupSql ?? "",
        ...earlierChanges,
      ].join("\n"),
    );
  }

  /** Runs one statement in a read-only transaction that is always undone, so no query can break the match. */
  async read(sql: string): Promise<QueryOutcome> {
    if (isEmpty(sql)) return { ok: false, message: "A tela está vazia. Escreva uma consulta e rode de novo." };
    try {
      const result = await this.db.transaction(async (transaction) => {
        await transaction.exec("SET TRANSACTION READ ONLY");
        const queried = await transaction.query<unknown[]>(sql, [], { rowMode: "array" });
        await transaction.rollback();
        return queried;
      });
      return { ok: true, result: toResult(result) };
    } catch (error) {
      return { ok: false, message: translateError(error, sql, this.currentLevel) };
    }
  }

  /** Runs a script that changes data on fresh tables, and returns how the tables ended up. */
  async write(sql: string, mission: Mission): Promise<ScriptOutcome> {
    const rules = mission.write;
    if (!rules) throw new Error(`Mission ${mission.id} does not change data`);
    if (isEmpty(sql)) return { ok: false, message: "A tela está vazia. Escreva um comando e rode de novo." };
    await this.reset();
    const before = rules.needsIndex ? await this.explain(rules.verifySql) : "";
    try {
      for (let run = 0; run < (rules.runs ?? 1); run++) await this.db.exec(sql);
    } catch (error) {
      await this.reset();
      return { ok: false, message: translateError(error, sql, this.currentLevel) };
    }
    // Whatever was not committed is lost here, as it would be in a real connection that drops.
    await this.db.exec("ROLLBACK");
    try {
      const plan = rules.needsIndex ? { before, after: await this.explain(rules.verifySql) } : null;
      const state = toResult(await this.db.query<unknown[]>(rules.verifySql, [], { rowMode: "array" }));
      return { ok: true, state, plan };
    } catch {
      return { ok: false, message: "O comando desmontou uma tabela que a missão usa. Desfiz tudo: tente de novo." };
    } finally {
      await this.reset();
    }
  }

  private get currentLevel(): Level {
    if (!this.level) throw new Error("No level loaded");
    return this.level;
  }

  private async reset(): Promise<void> {
    await this.load(this.currentLevel, this.missionIndex);
  }

  private async explain(sql: string): Promise<string> {
    await this.db.exec("ANALYZE");
    const plan = await this.db.query<unknown[]>(`EXPLAIN ${sql}`, [], { rowMode: "array" });
    return plan.rows.map((row) => String(row[0])).join("\n");
  }
}
