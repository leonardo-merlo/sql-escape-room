import type { QueryResult } from "../db/level-database";
import type { GameState, RunEffect } from "../game/game-state";
import type { TableInfo } from "../levels/types";
import { button, element } from "./dom";

const MAX_ROWS = 50;
/** With more tables than this, the lists start closed so the screen still fits. */
const TABLES_OPEN = 2;

interface TerminalHandlers {
  onRun: (sql: string) => void;
  onHint: () => void;
  onNotebook: () => void;
  onClose: () => void;
}

function renderTable({ name, meaning, columns }: TableInfo, open: boolean): HTMLElement {
  const list = element("ul", "terminal-columns");
  for (const column of columns) list.append(element("li", "", element("code", "", column.name), ` ${column.meaning}`));
  const details = element("details", "terminal-table", element("summary", "", element("code", "", name), ` ${meaning}`), list);
  details.open = open;
  return details;
}

function renderRows(result: QueryResult, numbered: boolean): Node[] {
  const headerRow = element("tr");
  if (numbered) headerRow.append(element("th", "", "ordem"));
  headerRow.append(...result.fields.map((field) => element("th", "", field)));
  const body = element("tbody");
  result.rows.slice(0, MAX_ROWS).forEach((row, index) => {
    const line = element("tr");
    if (numbered) line.append(element("td", "is-order", `${index + 1}º`));
    line.append(...row.map((value) => element("td", value === null ? "is-null" : "", value === null ? "NULL" : String(value))));
    body.append(line);
  });
  const count = result.rows.length;
  const total = count > MAX_ROWS ? `${count} linhas. Aqui estão as ${MAX_ROWS} primeiras.` : `${count} ${count === 1 ? "linha" : "linhas"}`;
  return [element("table", "", element("thead", "", headerRow), body), element("p", "terminal-note", total)];
}

export class Terminal {
  readonly root = element("section", "terminal");
  private readonly tables = element("div", "terminal-tables");
  private readonly input = element("textarea", "terminal-input");
  private readonly runButton: HTMLButtonElement;
  private readonly hintButton: HTMLButtonElement;
  private readonly goButton: HTMLButtonElement;
  private readonly hints = element("ol", "terminal-hints");
  private readonly message = element("p", "terminal-message");
  private readonly output = element("div", "terminal-output");

  constructor(handlers: TerminalHandlers) {
    this.root.setAttribute("aria-label", "Computador");
    this.input.spellcheck = false;
    this.input.placeholder = "Escreva sua consulta aqui";
    this.input.setAttribute("aria-label", "Consulta SQL");
    this.input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        if (!this.runButton.disabled) handlers.onRun(this.input.value);
      }
    });
    this.input.addEventListener("input", () => this.fitInput());
    this.runButton = button("Rodar (Enter)", "primary", () => handlers.onRun(this.input.value));
    this.hintButton = button("Dica", "quiet", handlers.onHint);
    this.goButton = button("Levantar e ir até lá (Esc)", "primary", handlers.onClose);
    this.message.setAttribute("role", "status");
    this.root.append(
      element("header", "terminal-header", element("h2", "", "Computador"), button("Fechar (Esc)", "quiet", handlers.onClose)),
      this.tables,
      this.input,
      element(
        "div",
        "terminal-actions",
        this.runButton,
        this.hintButton,
        button("Caderno", "quiet", handlers.onNotebook),
        element("span", "terminal-note", "Shift+Enter pula linha"),
      ),
      this.hints,
      this.message,
      this.goButton,
      this.output,
    );
    this.root.hidden = true;
    this.goButton.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.root.hidden = false;
    this.fitInput();
    this.focus();
  }

  focus(): void {
    this.input.focus();
    const gap = this.input.value.indexOf("____");
    if (gap >= 0) this.input.setSelectionRange(gap, gap + 4);
  }

  close(): void {
    this.root.hidden = true;
    this.input.blur();
  }

  loadMission(state: GameState): void {
    const { mission, level } = state;
    const shown = mission.tables.flatMap((name) => level.tables.filter((table) => table.name === name));
    this.tables.replaceChildren(
      element("p", "terminal-tables-title", shown.length === 1 ? "Tabela desta missão" : "Tabelas desta missão"),
      ...shown.map((table) => renderTable(table, shown.length <= TABLES_OPEN)),
    );
    this.input.value = mission.starterSql;
    this.goButton.hidden = true;
    this.setMessage("", "");
    this.output.replaceChildren();
    this.showHints(state);
  }

  setBusy(busy: boolean): void {
    this.runButton.disabled = busy;
  }

  showHints(state: GameState): void {
    const total = state.mission.hints.length;
    const waiting = state.triesUntilHints;
    this.hints.replaceChildren(...state.hints.map((hint) => element("li", "", hint)));
    this.hintButton.disabled = waiting > 0 || state.hints.length >= total;
    if (waiting > 0) this.hintButton.textContent = `Teste: dica após ${waiting} ${waiting === 1 ? "tentativa" : "tentativas"}`;
    else this.hintButton.textContent = state.hints.length >= total ? "Sem mais dicas" : `Dica ${state.hints.length + 1} de ${total}`;
  }

  showEffect(effect: RunEffect): void {
    this.setMessage(effect.message, `is-${effect.kind}`);
    this.goButton.hidden = effect.kind !== "right";
    const nodes: Node[] = [];
    if (effect.plan) {
      nodes.push(
        element("p", "terminal-note", "Plano da busca antes do seu comando"),
        element("pre", "", effect.plan.before),
        element("p", "terminal-note", "Plano da busca depois"),
        element("pre", "", effect.plan.after),
      );
    }
    if (effect.result && effect.result.fields.length > 0) nodes.push(...renderRows(effect.result, effect.numbered && effect.lit.length > 1));
    this.output.replaceChildren(...nodes);
    this.output.scrollTop = 0;
  }

  private setMessage(text: string, className: string): void {
    this.message.textContent = text;
    this.message.className = `terminal-message ${className}`;
  }

  /** The box grows with the query, so a long one never hides behind a scroll bar. */
  private fitInput(): void {
    const lines = this.input.value.split("\n").length;
    this.input.rows = Math.min(14, Math.max(4, lines + 1));
  }
}
