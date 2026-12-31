const DIRECTIONS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function isTyping(event: KeyboardEvent): boolean {
  return event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
}

export class MovementKeys {
  private readonly pressed = new Set<string>();

  constructor() {
    window.addEventListener("keydown", (event) => {
      if (isTyping(event) || event.ctrlKey || event.metaKey || !(event.code in DIRECTIONS)) return;
      event.preventDefault();
      this.pressed.add(event.code);
    });
    window.addEventListener("keyup", (event) => this.pressed.delete(event.code));
    window.addEventListener("blur", () => this.pressed.clear());
  }

  clear(): void {
    this.pressed.clear();
  }

  read(): { right: number; up: number } {
    let right = 0;
    let up = 0;
    for (const code of this.pressed) {
      const direction = DIRECTIONS[code];
      right += direction?.[0] ?? 0;
      up += direction?.[1] ?? 0;
    }
    return { right: Math.sign(right), up: Math.sign(up) };
  }
}
