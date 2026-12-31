import type { CheckContext, MistakeCheck, TableRow } from "./types";

const PLAIN_SELECT = /^SELECT [\w*., ]+ FROM \w+( LIMIT \d+)? ?;?$/;

/** True for a SELECT without any other part: looking around is good practice, so it never counts as a mistake. */
export function isExploration(upperSql: string): boolean {
  return PLAIN_SELECT.test(upperSql.trim());
}

export function numbers(rows: TableRow[], column: string): number[] {
  return rows.map((row) => row[column]).filter((value): value is number => typeof value === "number");
}

export function isDescending(values: number[]): boolean {
  return values.every((value, index) => index === 0 || (values[index - 1] ?? value) >= value);
}

/** Fires when the query does not use a word that the objective needs. */
export function lacks(pattern: RegExp, message: string): MistakeCheck {
  return { test: ({ sql }: CheckContext) => !pattern.test(sql), message };
}

export const COLORS = {
  blue: 0x3f78cf,
  green: 0x3f9f67,
  red: 0xcb4a41,
  amber: 0xd9952f,
  teal: 0x2f9a9a,
  purple: 0x8059b8,
  slate: 0x5d6f8c,
  rose: 0xc25b83,
} as const;
