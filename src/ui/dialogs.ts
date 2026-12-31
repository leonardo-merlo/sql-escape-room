import type { SavedGame } from "../game/progress";
import type { ConfrontationRound, Level, SpokenQuestion, StoryNote } from "../levels/types";
import { button, element } from "./dom";

/** Full-screen windows of the story. Each one waits for the player and then gives an answer back. */
export class Dialogs {
  readonly root = element("div", "dialog-layer");

  constructor() {
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  show<Answer>(build: (close: (answer: Answer) => void) => HTMLElement): Promise<Answer> {
    return new Promise((resolve) => {
      const card = build((answer) => {
        this.root.hidden = true;
        this.root.replaceChildren();
        resolve(answer);
      });
      this.root.replaceChildren(card);
      this.root.hidden = false;
      this.root.scrollTop = 0;
      card.querySelector<HTMLButtonElement>("button.primary:enabled")?.focus({ preventScroll: true });
    });
  }

  showNote(note: StoryNote): Promise<void> {
    return this.show((close) =>
      element(
        "section",
        "card paper",
        element("h2", "", note.title),
        ...note.paragraphs.map((text) => element("p", "", text)),
        element("p", "paper-evidence", element("strong", "", "Anotado no caso: "), note.evidence),
        button("Continuar (Enter)", "primary", () => close()),
      ),
    );
  }

  /** The player answers out loud, compares with a model answer and says how it went. */
  askSpoken({ question, answer }: SpokenQuestion): Promise<boolean> {
    return this.show((close) => {
      const reveal = button("Já respondi: mostrar um exemplo", "primary", () => {
        const good = button("Expliquei bem", "primary", () => close(true));
        reveal.replaceWith(
          element("p", "spoken-answer", answer),
          element("p", "", "Compare com o que você disse. Não precisa ser igual: precisa ter as mesmas ideias."),
          element("div", "terminal-actions", good, button("Preciso rever", "quiet", () => close(false))),
        );
        good.focus();
      });
      return element(
        "section",
        "card",
        element("p", "card-kicker", "Treino de entrevista"),
        element("h2", "", question),
        element("p", "", "Responda em voz alta, com as suas palavras, como se alguém estivesse na sua frente. Depois confira."),
        reveal,
      );
    });
  }

  showFloor(level: Level, summary: string | null): Promise<void> {
    return this.show((close) => {
      const card = element("section", "card floor-card", element("p", "card-kicker", `${level.floor} · ${level.room}`), element("h1", "", level.question));
      if (summary) card.append(element("p", "floor-summary", summary));
      card.append(element("h3", "", "Até aqui"), ...level.recap.map((text) => element("p", "", text)));
      card.append(element("h3", "", "Agora"), ...level.scene.map((text) => element("p", "", text)));
      card.append(button("Entrar (Enter)", "primary", () => close()));
      return card;
    });
  }

  confront(intro: string, rounds: ConfrontationRound[]): Promise<void> {
    return this.show((close) => {
      const card = element("section", "card");
      const showRound = (index: number): void => {
        const round = rounds[index];
        if (!round) {
          close();
          return;
        }
        const reply = element("p", "terminal-message");
        reply.setAttribute("role", "status");
        const options = element("div", "confront-options");
        for (const option of round.options) {
          const choice = button(option.text, "quiet confront-option", () => {
            reply.textContent = option.reply;
            reply.className = `terminal-message ${option.correct ? "is-right" : "is-wrong"}`;
            if (!option.correct) {
              choice.disabled = true;
              return;
            }
            const next = button(index + 1 < rounds.length ? "Continuar" : "Desligar o interfone", "primary", () => showRound(index + 1));
            options.replaceChildren(element("p", "confront-chosen", option.text));
            card.append(next);
            next.focus();
          });
          options.append(choice);
        }
        card.replaceChildren(
          element("p", "card-kicker", `Interfone · desculpa ${index + 1} de ${rounds.length}`),
          ...(index === 0 ? [element("p", "", intro)] : []),
          element("h2", "", round.claim),
          options,
          reply,
        );
      };
      showRound(0);
      return card;
    });
  }

  showEnding(title: string, paragraphs: string[]): Promise<void> {
    return this.show((close) =>
      element(
        "section",
        "card paper",
        element("h1", "", title),
        ...paragraphs.map((text) => element("p", "", text)),
        button("Ver como você foi", "primary", () => close()),
      ),
    );
  }

  showReport(report: HTMLElement): Promise<void> {
    return this.show((close) =>
      element(
        "section",
        "card report-card",
        element("p", "card-kicker", "Caso encerrado"),
        element("h1", "", "O seu desempenho"),
        report,
        button("Voltar ao menu", "primary", () => close()),
      ),
    );
  }
}

export type MenuChoice = { kind: "continue" } | { kind: "level"; index: number } | { kind: "restart" } | { kind: "report" };

interface MenuOptions {
  levels: Level[];
  saved: SavedGame | null;
  isOpenFloor: (index: number) => boolean;
  /** True when the menu was opened in the middle of the game. */
  playing: boolean;
}

export function buildMenu({ levels, saved, isOpenFloor, playing }: MenuOptions, choose: (choice: MenuChoice) => void): HTMLElement {
  const current = saved ? levels[saved.level] : undefined;
  const card = element(
    "section",
    "card menu-card",
    element("h1", "", "O caderno da Marta"),
    element("p", "", "Uma pessoa sumiu, o dinheiro também, e você ficou trancado no 6º andar. Para descer até a saída, você vai interrogar os bancos de dados da empresa em SQL."),
    element(
      "ul",
      "card-keys",
      element("li", "", element("kbd", "", "W"), element("kbd", "", "A"), element("kbd", "", "S"), element("kbd", "", "D"), " ou setas para andar"),
      element("li", "", element("kbd", "", "E"), " para usar o que estiver perto"),
      element("li", "", element("kbd", "", "C"), " para abrir o caderno, com comandos, pistas e o caso"),
      element("li", "", element("kbd", "", "M"), " para ver o prédio inteiro, e de novo para voltar"),
      element("li", "", element("kbd", "", "Esc"), " para fechar a janela aberta"),
    ),
  );
  if (saved && current && !saved.finished) {
    const label = playing ? "Voltar ao jogo" : `Continuar: ${current.floor}, missão ${saved.mission + 1} de ${current.missions.length}`;
    card.append(button(label, "primary", () => choose({ kind: "continue" })));
  } else {
    card.append(button(saved ? "Jogar de novo desde o 6º andar" : "Começar", "primary", () => choose({ kind: "level", index: 0 })));
    if (saved) card.append(button("Ver meu desempenho", "quiet", () => choose({ kind: "report" })));
  }
  const floors = element("div", "menu-floors");
  levels.forEach((level, index) => {
    const isOpen = isOpenFloor(index);
    const floor = button(isOpen ? `${level.floor}, ${level.room}` : `${level.floor}, trancado`, "quiet", () => choose({ kind: "level", index }));
    floor.disabled = !isOpen;
    floors.append(floor);
  });
  card.append(element("h3", "", "Começar em um andar"), floors);
  if (saved) {
    const restart = button("Apagar meu progresso", "link", () => {
      const confirm = element(
        "div",
        "terminal-actions",
        element("span", "", "Isso apaga notas e andares abertos."),
        button("Apagar tudo", "quiet", () => choose({ kind: "restart" })),
        button("Cancelar", "quiet", () => confirm.replaceWith(restart)),
      );
      restart.replaceWith(confirm);
    });
    card.append(element("p", "terminal-note", "Refazer um andar troca as notas dele pelas novas."), restart);
  }
  return card;
}

export class Keypad {
  readonly root = element("div", "dialog-layer");
  private readonly input = element("input", "keypad-input");
  private readonly instruction = element("p");
  private readonly message = element("p", "terminal-message");
  private length = 4;

  constructor(onSubmit: (code: string) => void, onClose: () => void) {
    this.input.inputMode = "numeric";
    this.input.autocomplete = "off";
    this.input.setAttribute("aria-label", "Código");
    this.input.addEventListener("input", () => {
      this.input.value = this.input.value.replace(/\D/g, "");
    });
    this.message.setAttribute("role", "status");
    const submit = element("button", "primary", "Testar código");
    submit.type = "submit";
    const form = element(
      "form",
      "card keypad",
      element("h2", "", "Digite o código"),
      this.instruction,
      this.input,
      this.message,
      element("div", "terminal-actions", submit, button("Voltar (Esc)", "quiet", onClose)),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (this.input.value.length < this.length) this.showMessage(`Faltam dígitos: são ${this.length}.`);
      else onSubmit(this.input.value);
    });
    this.root.append(form);
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(instruction: string, length: number): void {
    this.length = length;
    this.input.maxLength = length;
    this.input.placeholder = "0".repeat(length);
    this.instruction.textContent = instruction;
    this.input.value = "";
    this.message.textContent = "";
    this.message.className = "terminal-message";
    this.root.hidden = false;
    this.input.focus();
  }

  close(): void {
    this.root.hidden = true;
    this.input.blur();
  }

  showMessage(text: string): void {
    this.message.textContent = text;
    this.message.className = "terminal-message is-error";
    this.input.select();
  }
}
