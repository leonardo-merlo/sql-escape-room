import type { GameState } from "../game/game-state";
import { button, element } from "./dom";

const TOAST_DURATION = 6500;
const KIND_LABEL = { lesson: "comando novo", practice: "revisão", test: "teste" } as const;

export class Hud {
  readonly root = element("div", "hud");
  private readonly step = element("p", "objective-step");
  private readonly title = element("h1", "objective-title");
  private readonly text = element("p", "objective-text");
  private readonly clue = element("p", "objective-clue");
  private readonly prompt = element("div", "prompt");
  private readonly toast = element("div", "toast");
  private readonly mapButton: HTMLButtonElement;
  private toastTimer = 0;

  constructor(onNotebook: () => void, onMap: () => void, onMenu: () => void) {
    this.toast.setAttribute("role", "status");
    this.mapButton = button("Ver o prédio", "quiet", onMap);
    this.root.append(
      element("section", "objective", this.step, this.title, this.text, this.clue),
      element(
        "footer",
        "keys",
        element("span", "", element("kbd", "", "W"), element("kbd", "", "A"), element("kbd", "", "S"), element("kbd", "", "D"), " ou setas: andar"),
        element("span", "", element("kbd", "", "E"), " usar"),
        element("span", "", element("kbd", "", "C"), " caderno e pistas"),
        element("span", "", element("kbd", "", "M"), " ver o prédio"),
        button("Abrir caderno", "quiet", onNotebook),
        this.mapButton,
        button("Menu", "quiet", onMenu),
      ),
      this.prompt,
      this.toast,
    );
    this.prompt.hidden = true;
    this.toast.hidden = true;
  }

  showObjective(state: GameState): void {
    const { mission, level } = state;
    this.step.textContent = `${level.floor}, ${level.room} · ${state.missionIndex + 1} de ${level.missions.length} · ${KIND_LABEL[mission.kind]}`;
    this.title.textContent = mission.title;
    this.text.textContent = state.solved ? mission.success : mission.objective;
    const clue = state.solved ? null : state.visibleClue;
    this.clue.textContent = clue ?? "";
    this.clue.hidden = clue === null;
  }

  showMapState(isOpen: boolean): void {
    this.mapButton.textContent = isOpen ? "Voltar ao andar" : "Ver o prédio";
  }

  showPrompt(label: string | null, x = 0, y = 0): void {
    this.prompt.hidden = label === null;
    if (label === null) return;
    if (this.prompt.dataset.label !== label) {
      this.prompt.dataset.label = label;
      this.prompt.replaceChildren(element("kbd", "", "E"), ` ${label}`);
    }
    this.prompt.style.transform = `translate(-50%, -100%) translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  showToast(message: string): void {
    window.clearTimeout(this.toastTimer);
    this.toast.textContent = message;
    this.toast.hidden = false;
    this.toastTimer = window.setTimeout(() => this.hideToast(), TOAST_DURATION);
  }

  hideToast(): void {
    this.toast.hidden = true;
  }
}
