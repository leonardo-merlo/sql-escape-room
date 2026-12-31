import type { QueryResult } from "../db/level-database";
import { withoutStrings } from "../db/error-translator";
import type { CellValue, CheckContext, Level, Mission, TableRow } from "../levels/types";

const KEY_SEPARATOR = "\u0001";

function normalize(value: CellValue): string {
  if (value === null) return "null";
  if (typeof value === "number") return `n${Math.round(value * 100) / 100}`;
  return `${typeof value === "string" ? "s" : "b"}${value}`;
}

function columnOf(result: QueryResult, index: number): string[] {
  return result.rows.map((row) => normalize(row[index] ?? null));
}

function sameValues(left: string[], right: string[]): boolean {
  const first = [...left].sort();
  const second = [...right].sort();
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

function rowKeys(result: QueryResult, columns: number[]): string[] {
  return result.rows.map((row) => columns.map((column) => normalize(row[column] ?? null)).join(KEY_SEPARATOR));
}

/** Tries every way of pairing the expected columns with the returned ones, whatever their names. */
function findPairing(expected: QueryResult, actual: QueryResult, ordered: boolean): number[] | null {
  const expectedKeys = rowKeys(expected, expected.fields.map((_, index) => index));
  const candidates = expected.fields.map((name, index) => {
    const values = columnOf(expected, index);
    return actual.fields
      .map((field, position) => ({ field, position }))
      .filter(({ position }) => sameValues(values, columnOf(actual, position)))
      .sort((left, right) => Number(right.field === name) - Number(left.field === name))
      .map(({ position }) => position);
  });
  const search = (chosen: number[]): number[] | null => {
    const options = candidates[chosen.length];
    if (!options) {
      const keys = rowKeys(actual, chosen);
      const matches = ordered
        ? keys.every((key, index) => key === expectedKeys[index])
        : sameValues(keys, expectedKeys);
      return matches ? chosen : null;
    }
    for (const option of options) {
      const found = chosen.includes(option) ? null : search([...chosen, option]);
      if (found) return found;
    }
    return null;
  };
  return search([]);
}

export function toObjects(result: QueryResult): TableRow[] {
  return result.rows.map((row) => {
    const entry: TableRow = {};
    result.fields.forEach((field, index) => {
      const name = field.toLowerCase();
      if (!(name in entry)) entry[name] = row[index] ?? null;
    });
    return entry;
  });
}

/** When the query left the item id out but the other columns point to one item only, adds the id. */
export function withItemId(result: QueryResult, level: Level): QueryResult {
  if (!level.itemTable || result.fields.includes("id")) return result;
  const table = level.tables.find((candidate) => candidate.name === level.itemTable);
  if (!table) return result;
  const known = table.columns.map((column) => column.name).filter((name) => result.fields.includes(name));
  if (known.length === 0) return result;
  const ids: CellValue[] = [];
  for (const row of toObjects(result)) {
    const matches = table.rows.filter((candidate) => known.every((name) => candidate[name] === row[name]));
    if (matches.length !== 1) return result;
    ids.push(matches[0]?.id ?? null);
  }
  return { fields: [...result.fields, "id"], rows: result.rows.map((row, index) => [...row, ids[index] ?? null]) };
}

function contextOf(result: QueryResult, sql: string): CheckContext {
  return { rows: toObjects(result), sql: withoutStrings(sql).toUpperCase().replace(/\s+/g, " ") };
}

/** Null when the answer is right; otherwise what is missing, in plain language. */
export function findMistake(mission: Mission, expected: QueryResult, actual: QueryResult, sql: string): string | null {
  if (findPairing(expected, actual, mission.ordered ?? false)) return null;
  if (actual.fields.length === 0) return "A consulta não pediu nenhuma coluna. Depois do SELECT, diga o que mostrar.";
  const context = contextOf(actual, sql);
  const known = mission.checks.find((check) => check.test(context));
  if (known) return known.message;
  if (actual.rows.length === 0) {
    return "Nenhuma linha passou. Confira se os valores estão escritos iguais aos da tabela, com as mesmas letras minúsculas.";
  }
  if (mission.ordered && findPairing(expected, actual, false)) {
    return "As linhas estão certas, mas a ordem não. Releia o que deve vir primeiro.";
  }
  if (actual.rows.length > expected.rows.length) return "Vieram linhas a mais. Releia o objetivo: falta filtrar, agrupar ou cortar alguma coisa.";
  if (actual.rows.length < expected.rows.length) return "Faltam linhas. Alguma condição cortou mais do que o objetivo pede.";
  const missing = expected.fields.find((_, index) => {
    const values = columnOf(expected, index);
    return !actual.fields.some((_, position) => sameValues(values, columnOf(actual, position)));
  });
  const label = missing ? mission.answerColumns[missing] : undefined;
  return label
    ? `A quantidade de linhas bate, mas falta (ou está diferente) esta coluna: ${label}.`
    : "Quase. A quantidade de linhas bate, mas os valores não. Releia o objetivo.";
}

/** Same comparison for missions that change data. */
export function findStateMistake(mission: Mission, expected: QueryResult, state: QueryResult, sql: string): string | null {
  const known = mission.checks.find((check) => check.test(contextOf(state, sql)));
  if (known) return known.message;
  return findPairing(expected, state, false) ? null : "O comando rodou, mas as tabelas não ficaram como o objetivo pede. Veja abaixo como ficaram.";
}
