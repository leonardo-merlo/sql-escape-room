import type { LevelDatabase } from "../db/level-database";
import { isTyping, MovementKeys } from "../input";
import { confrontation, confrontationIntro, endingParagraphs, endingTitle } from "../levels/finale";
import type { ItemStyle, Level } from "../levels/types";
import type { ConnectorKind } from "../scene/connector";
import { planOf } from "../scene/plans";
import type { Interactable } from "../scene/room-builder";
import type { RoomScene } from "../scene/room-scene";
import { buildMenu, Dialogs, Keypad, type MenuChoice } from "../ui/dialogs";
import { Hud } from "../ui/hud";
import { Notebook } from "../ui/notebook";
import { renderReport } from "../ui/report-view";
import { Terminal } from "../ui/terminal";
import { GameState } from "./game-state";
import { buildReport, missionScore, newGame, type SavedGame, saveGame } from "./progress";

const OPENING_TIME = 900;
const FADE_TIME = 450;
/** The first floors are always open; the others open when the player gets there. */
const FREE_FLOORS = 2;

const ITEM_NAMES: Record<ItemStyle, string> = {
  drawer: "a gaveta",
  locker: "o armário",
  safe: "o cofre",
  box: "a caixa",
  monitor: "o monitor",
  rack: "a torre",
};

const EXIT_NAMES: Record<ConnectorKind, string> = {
  stairs: "a porta da escada",
  elevator: "o elevador",
  garage: "o portão da garagem",
};

const wait = (time: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, time));

/** Connects the player, the room, the computer and the story. */
export class Game {
  private readonly keys = new MovementKeys();
  private readonly dialogs = new Dialogs();
  private readonly hud: Hud;
  private readonly terminal: Terminal;
  private readonly keypad: Keypad;
  private state: GameState;
  private notebook: Notebook;
  /** True while a scene plays and the player cannot act. */
  private busy = true;

  constructor(
    private readonly app: HTMLElement,
    private readonly room: RoomScene,
    private readonly database: LevelDatabase,
    private readonly levels: Level[],
    private saved: SavedGame | null,
  ) {
    this.state = new GameState(levels, database, saved ?? newGame());
    this.notebook = new Notebook(this.state, () => this.toggleNotebook());
    this.hud = new Hud(
      () => this.toggleNotebook(),
      () => this.toggleMap(),
      () => void this.openMenu(true),
    );
    this.terminal = new Terminal({
      onRun: (sql) => void this.runQuery(sql),
      onHint: () => {
        this.state.revealHint();
        this.terminal.showHints(this.state);
        this.terminal.focus();
      },
      onNotebook: () => this.toggleNotebook(),
      onClose: () => this.closeTerminal(),
    });
    this.keypad = new Keypad(
      (code) => this.tryCode(code),
      () => this.keypad.close(),
    );
    this.hud.root.hidden = true;
    app.append(this.hud.root, this.terminal.root, this.notebook.root, this.keypad.root, this.dialogs.root);
    window.addEventListener("keydown", (event) => this.onKey(event));
    window.addEventListener("resize", () => this.updateLayout());
    window.addEventListener("pagehide", () => {
      if (this.saved) saveGame(this.saved);
    });
  }

  start(): void {
    this.room.showBuilding(this.state.saved.level, this.reachedFloor, true);
    this.room.setMapOpen(true);
    void this.openMenu(false);
  }

  frame(delta: number): void {
    const canMove = this.canMove;
    const { right, up } = canMove ? this.keys.read() : { right: 0, up: 0 };
    this.room.update(delta, right, up);
    if (!this.busy && !this.dialogs.isOpen && !document.hidden) this.state.addTime(delta);
    this.hud.showMapState(this.room.isMapOpen);
    const item = canMove && !this.room.isMapOpen ? this.room.nearest() : null;
    const label = item ? this.describe(item) : null;
    const point = item && label ? this.room.toScreen(item.anchor) : null;
    this.hud.showPrompt(label, point?.x, point?.y);
  }

  private get canMove(): boolean {
    return !this.busy && !this.terminal.isOpen && !this.notebook.isOpen && !this.keypad.isOpen && !this.dialogs.isOpen;
  }

  private onKey(event: KeyboardEvent): void {
    if (this.busy || this.dialogs.isOpen || event.repeat) return;
    if (event.code === "Escape") {
      if (this.room.isMapOpen) this.room.setMapOpen(false);
      else if (this.notebook.isOpen) this.toggleNotebook();
      else if (this.keypad.isOpen) this.keypad.close();
      else if (this.terminal.isOpen) this.closeTerminal();
      return;
    }
    if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleNotebook();
    } else if (event.code === "KeyM") {
      event.preventDefault();
      this.toggleMap();
    } else if (event.code === "KeyE" && this.canMove && !this.room.isMapOpen) {
      event.preventDefault();
      const item = this.room.nearest();
      if (item && this.describe(item)) this.interact(item);
    }
  }

  // Menu and floors

  private async openMenu(playing: boolean): Promise<void> {
    if (playing && !this.canMove) return;
    this.keys.clear();
    const choice = await this.dialogs.show<MenuChoice>((close) =>
      buildMenu({ levels: this.levels, saved: this.saved, isOpenFloor: (index) => this.isOpenFloor(index), playing }, close),
    );
    if (choice.kind === "report") {
      await this.dialogs.showReport(renderReport(buildReport(this.levels, this.state.saved)));
      await this.openMenu(playing);
      return;
    }
    if (choice.kind === "restart") {
      this.useGame(newGame());
      saveGame(this.state.saved);
      this.saved = null;
      this.hud.root.hidden = true;
      this.busy = true;
      await this.openMenu(false);
      return;
    }
    if (choice.kind === "continue" && playing) return;
    if (choice.kind === "level") {
      if (this.state.saved.finished) this.state.saved.finished = false;
      this.state.goToLevel(choice.index);
    }
    this.saved = this.state.saved;
    await this.enterLevel(choice.kind === "level" || this.state.missionIndex === 0 ? "" : null);
  }

  private useGame(saved: SavedGame): void {
    this.state = new GameState(this.levels, this.database, saved);
    const notebook = new Notebook(this.state, () => this.toggleNotebook());
    this.notebook.root.replaceWith(notebook.root);
    this.notebook = notebook;
  }

  private isOpenFloor(index: number): boolean {
    if (index < FREE_FLOORS) return true;
    const first = this.levels.slice(0, index).reduce((sum, level) => sum + level.missions.length, 0);
    return (this.saved?.reached ?? 0) >= first;
  }

  /** Null as summary means that the player is coming back to the middle of a floor. */
  private async enterLevel(summary: string | null): Promise<void> {
    this.busy = true;
    this.hud.root.hidden = true;
    this.hud.hideToast();
    this.app.classList.add("is-faded");
    await wait(FADE_TIME);
    this.room.showBuilding(this.state.saved.level, this.reachedFloor, this.state.missionIndex > 0);
    const loading = this.state.enterLevel();
    this.app.classList.remove("is-faded");
    if (summary !== null) await this.dialogs.showFloor(this.state.level, summary || null);
    await loading;
    this.hud.root.hidden = false;
    this.busy = false;
    this.showMission();
    if (summary === null) this.hud.showToast("Progresso recuperado. O caderno guarda as pistas e o caso até aqui.");
    // The very first mission only asks to run a ready query, so the notebook stays closed there.
    else if (this.state.saved.level > 0 && this.state.mission.page) this.notebook.openNewPage();
  }

  /** The player walks down to the next floor, which joins the building on screen. */
  private async walkToNextFloor(summary: string): Promise<void> {
    await this.room.descend();
    // Building the tables can freeze the screen for a moment, so it waits until the player is reading.
    const reading = this.dialogs.showFloor(this.state.level, summary);
    await wait(FADE_TIME);
    await this.state.enterLevel();
    await reading;
    this.hud.root.hidden = false;
    this.busy = false;
    this.showMission();
    if (this.state.mission.page) this.notebook.openNewPage();
  }

  /** The lowest floor the player has already been to. */
  private get reachedFloor(): number {
    const { reached } = this.state.saved;
    let first = 0;
    let floor = 0;
    this.levels.forEach((level, index) => {
      if (reached >= first) floor = index;
      first += level.missions.length;
    });
    return floor;
  }

  private showMission(): void {
    this.terminal.loadMission(this.state);
    this.room.setHighlight([], false);
    this.room.showLoosePage(false);
    this.refresh();
  }

  private refresh(): void {
    this.hud.showObjective(this.state);
    this.room.setMarker(this.state.marker);
  }

  // Windows

  private updateLayout(): void {
    this.room.setPanelWidth(this.terminal.isOpen ? this.terminal.root.offsetWidth : 0);
    this.app.classList.toggle("has-terminal", this.terminal.isOpen);
  }

  private toggleMap(): void {
    if (this.canMove) this.room.setMapOpen(!this.room.isMapOpen);
  }

  private closeTerminal(): void {
    this.terminal.close();
    this.updateLayout();
  }

  private toggleNotebook(): void {
    if (this.busy || this.keypad.isOpen || this.dialogs.isOpen) return;
    this.room.setMapOpen(false);
    if (this.notebook.isOpen) {
      this.notebook.close();
      if (this.terminal.isOpen) this.terminal.focus();
    } else {
      this.keys.clear();
      this.notebook.open();
    }
  }

  private async runQuery(sql: string): Promise<void> {
    this.terminal.setBusy(true);
    const effect = await this.state.run(sql);
    this.terminal.setBusy(false);
    this.terminal.showEffect(effect);
    this.terminal.showHints(this.state);
    this.room.setHighlight(effect.lit, effect.numbered && effect.lit.length > 1);
    if (this.state.solved) {
      this.room.brighten();
      const goal = this.state.mission.goal;
      this.room.showLoosePage(goal.kind === "station" && goal.station === "table");
    }
    this.refresh();
  }

  // Room

  /** Null when there is nothing to do there now. */
  private describe(item: Interactable): string | null {
    if (item.kind === "up") return `Subir para ${this.floorName(this.room.floor - 1)}`;
    if (this.room.floor !== this.state.saved.level) {
      if (item.kind === "door") return `Descer para ${this.floorName(this.room.floor + 1)}`;
      return item.kind === "computer" ? "Ver o computador" : null;
    }
    const goal = this.state.openGoal;
    switch (item.kind) {
      case "computer":
        return "Usar o computador";
      case "item": {
        const subject = this.levels[this.state.saved.level]?.items.find((candidate) => candidate.id === item.itemId);
        const { itemStyle } = this.state.level;
        return `${itemStyle === "monitor" || itemStyle === "rack" ? "Ver" : "Abrir"} ${ITEM_NAMES[itemStyle]} ${subject?.title ?? ""}`;
      }
      case "table":
      case "board":
      case "door":
      case "marta":
        if (goal && goal.kind !== "item" && goal.station === item.kind) return goal.label;
        if (item.kind === "table") return null;
        if (item.kind === "marta") return "Falar com a Marta";
        if (item.kind === "board") return "Ler o mural";
        return `Ver ${this.exitName}`;
    }
  }

  private floorName(index: number): string {
    return `o ${this.levels[index]?.floor ?? "andar"}`;
  }

  private get exitName(): string {
    return EXIT_NAMES[planOf(this.state.level.id).exit.kind];
  }

  private async visitFloor(index: number): Promise<void> {
    this.busy = true;
    this.hud.hideToast();
    await this.room.visit(index);
    this.busy = false;
  }

  private interact(item: Interactable): void {
    this.keys.clear();
    if (item.kind === "up") {
      void this.visitFloor(this.room.floor - 1);
      return;
    }
    if (this.room.floor !== this.state.saved.level) {
      if (item.kind === "door") void this.visitFloor(this.room.floor + 1);
      else this.hud.showToast("Este andar já foi resolvido. O que você descobriu aqui está no caderno (tecla C), na aba Caso.");
      return;
    }
    const goal = this.state.openGoal;
    const { mission } = this.state;
    if (item.kind === "computer") {
      this.hud.hideToast();
      this.terminal.open();
      this.updateLayout();
      return;
    }
    if (item.kind === "item") {
      if (item.itemId === null) return;
      if (goal?.kind !== "item") this.hud.showToast("Trancado. As travas só obedecem à consulta certa, no computador.");
      else if (!goal.targets.includes(item.itemId)) this.hud.showToast(goal.specialMessages?.[item.itemId] ?? goal.wrongMessage);
      else {
        this.room.openItem(item.itemId);
        void this.finishMission(OPENING_TIME);
      }
      return;
    }
    if (goal && goal.kind !== "item" && goal.station === item.kind) {
      if (goal.kind === "code") this.keypad.open(goal.instruction, goal.code.length);
      else if (goal.kind === "confront") void this.confront();
      else void this.finishMission(0);
      return;
    }
    if (item.kind === "board") {
      if (mission.clueOnBoard) {
        this.state.boardRead = true;
        this.hud.showToast(`${mission.clue ?? ""} (Fica guardado no caderno, em Pistas.)`);
        this.refresh();
      } else {
        this.hud.showToast("Avisos antigos, escala de férias, o cardápio de terça. Nada útil agora.");
      }
    } else if (item.kind === "marta") {
      this.hud.showToast(mission.clue ?? "Marta: “O computador é seu.”");
    } else {
      const { exitName } = this;
      this.hud.showToast(`${exitName.charAt(0).toUpperCase()}${exitName.slice(1)} só libera quando a última consulta deste andar estiver certa.`);
    }
  }

  private tryCode(code: string): void {
    const goal = this.state.openGoal;
    if (goal?.kind !== "code") return;
    if (code !== goal.code) {
      this.keypad.showMessage("Código errado. A consulta está certa: confira a leitura, na ordem em que as linhas aparecem.");
      return;
    }
    this.keypad.close();
    void this.finishMission(0);
  }

  private async confront(): Promise<void> {
    await this.dialogs.confront(confrontationIntro, confrontation);
    await this.finishMission(0);
  }

  private async finishMission(delay: number): Promise<void> {
    this.busy = true;
    this.room.setMarker(null);
    this.hud.hideToast();
    await wait(delay);
    const { mission, level } = this.state;
    await this.dialogs.showNote(mission.found);
    if (mission.explain) this.state.recordSpoken(mission.id, await this.dialogs.askSpoken(mission.explain));
    const next = this.state.completeMission();
    if (next === "mission") {
      await this.state.enterMission();
      this.showMission();
      this.busy = false;
      if (this.state.mission.page) this.notebook.openNewPage();
      return;
    }
    this.hud.root.hidden = true;
    if (next === "level") {
      await this.walkToNextFloor(this.summarize(level));
      return;
    }
    await this.room.descend();
    await this.dialogs.showEnding(endingTitle, endingParagraphs);
    await this.dialogs.showReport(renderReport(buildReport(this.levels, this.state.saved)));
    await this.openMenu(false);
  }

  private summarize(level: Level): string {
    const scores = level.missions.flatMap((mission) => {
      const stats = this.state.saved.done[mission.id];
      return stats ? [missionScore(stats)] : [];
    });
    const average = Math.round(scores.reduce((sum, score) => sum + score, 0) / Math.max(1, scores.length));
    return `${level.floor} concluído, com nota ${average}. O detalhe por assunto está no caderno, em Desempenho.`;
  }
}
