import type { GameState } from "../game/game-state";
import { buildReport } from "../game/progress";
import type { Level, Mission, NotebookPage } from "../levels/types";
import { button, element } from "./dom";
import { renderReport } from "./report-view";

const SECTIONS = { commands: "Comandos", clues: "Pistas", story: "Caso", report: "Desempenho" } as const;
type Section = keyof typeof SECTIONS;

export class Notebook {
  readonly root = element("div", "notebook-layer");
  private readonly tabs = element("nav", "notebook-tabs");
  private readonly content = element("div", "notebook-content");
  private section: Section = "commands";
  private missionId = "";

  constructor(
    private readonly state: GameState,
    onClose: () => void,
  ) {
    const book = element(
      "section",
      "notebook",
      element("header", "notebook-header", element("h2", "", "Caderno da Marta"), button("Fechar (C)", "quiet", onClose)),
      this.tabs,
      this.content,
    );
    book.setAttribute("aria-label", "Caderno");
    this.root.append(book);
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Opens where the player left it. */
  open(): void {
    this.render();
    this.root.hidden = false;
  }

  /** Opens on the page of the current mission, when it brings a new one. */
  openNewPage(): void {
    this.section = "commands";
    this.missionId = this.state.mission.id;
    this.open();
  }

  close(): void {
    this.root.hidden = true;
  }

  private render(): void {
    this.tabs.replaceChildren(
      ...(Object.keys(SECTIONS) as Section[]).map((section) => {
        const tab = button(SECTIONS[section], "notebook-tab", () => {
          this.section = section;
          this.render();
        });
        tab.classList.toggle("is-selected", section === this.section);
        tab.setAttribute("aria-pressed", String(section === this.section));
        return tab;
      }),
    );
    this.content.className = `notebook-content is-${this.section}`;
    this.content.replaceChildren(...this.renderSection());
    this.content.scrollTop = 0;
  }

  private renderSection(): Node[] {
    switch (this.section) {
      case "commands":
        return this.renderCommands();
      case "clues":
        return this.renderClues();
      case "story":
        return this.renderStory();
      case "report":
        return [renderReport(buildReport(this.state.levels, this.state.saved))];
    }
  }

  private byFloor(): { level: Level; missions: { mission: Mission; done: boolean }[] }[] {
    return this.state.levels
      .map((level) => ({ level, missions: this.state.reachedMissions.filter((entry) => entry.level === level) }))
      .filter((floor) => floor.missions.length > 0);
  }

  private renderCommands(): Node[] {
    const pages = this.state.reachedMissions.flatMap(({ mission }) => (mission.page ? [{ id: mission.id, page: mission.page }] : []));
    const selected = pages.find((entry) => entry.id === this.missionId) ?? pages[pages.length - 1];
    const list = element("nav", "command-list");
    for (const { level, missions } of this.byFloor()) {
      const withPage = missions.flatMap(({ mission }) => (mission.page ? [{ id: mission.id, command: mission.page.command }] : []));
      if (withPage.length === 0) continue;
      list.append(element("p", "command-floor", level.floor));
      for (const { id, command } of withPage) {
        const item = button(command, "command-item", () => {
          this.missionId = id;
          this.render();
        });
        item.classList.toggle("is-selected", id === selected?.id);
        list.append(item);
      }
    }
    const article = element("article", "notebook-page");
    if (selected) article.append(...renderPage(selected.page));
    return [list, article];
  }

  private renderClues(): Node[] {
    const nodes: Node[] = [];
    for (const { level, missions } of this.byFloor().reverse()) {
      const list = element("ul", "clue-list");
      for (const { mission } of [...missions].reverse()) {
        const isCurrent = mission === this.state.mission && !this.state.saved.finished;
        const clue = isCurrent ? this.state.visibleClue : mission.clue;
        if (!clue && !(isCurrent && mission.clueOnBoard)) continue;
        const entry = element(
          "li",
          isCurrent ? "is-current" : "",
          element("strong", "", isCurrent ? `${mission.title} (missão atual)` : mission.title),
          element("p", "", clue ?? "A pista desta missão está no mural da sala. Vá ler."),
        );
        list.append(entry);
      }
      if (list.children.length > 0) nodes.push(element("h3", "", `${level.floor}, ${level.room}`), list);
    }
    return nodes.length > 0 ? nodes : [element("p", "", "Nenhuma pista ainda. A primeira aparece na próxima missão.")];
  }

  private renderStory(): Node[] {
    const floors = this.byFloor();
    const people = floors.flatMap(({ level }) => level.people);
    const nodes: Node[] = [
      element("h3", "", this.state.level.question),
      ...this.state.level.recap.map((text) => element("p", "", text)),
      element("h3", "", "O que você já descobriu"),
    ];
    for (const { level, missions } of [...floors].reverse()) {
      const found = missions.filter(({ done }) => done).map(({ mission }) => element("li", "", mission.found.evidence));
      if (found.length > 0) nodes.push(element("h4", "", `${level.floor}, ${level.room}`), element("ul", "", ...found));
    }
    if (nodes[nodes.length - 1]?.nodeName === "H3") nodes.push(element("p", "", "Nada ainda. Cada missão concluída anota uma linha aqui."));
    nodes.push(
      element("h3", "", "Pessoas"),
      element("ul", "", ...people.map((person) => element("li", "", element("strong", "", person.name), `: ${person.role}`))),
    );
    return nodes;
  }
}

function renderPage(page: NotebookPage): Node[] {
  return [
    element("h3", "", page.command),
    element("p", "notebook-summary", page.summary),
    element("ul", "", ...page.details.map((detail) => element("li", "", detail))),
    element("p", "", page.exampleIntro),
    element("pre", "", page.exampleSql),
    element("p", "", page.exampleResult),
    element("p", "notebook-interview", element("strong", "", "Na entrevista: "), page.interview),
  ];
}
