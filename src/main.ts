import { LevelDatabase } from "./db/level-database";
import { Game } from "./game/game";
import { loadGame } from "./game/progress";
import { levels } from "./levels";
import { RoomScene } from "./scene/room-scene";
import { element } from "./ui/dom";

const MAX_FRAME = 0.05;

const container = document.getElementById("app");
if (!container) throw new Error("Missing #app element");
const app = container;

const saved = loadGame(levels);
const room = new RoomScene(app, levels);
let game: Game | null = null;

let previousTime = performance.now();
function frame(now: number): void {
  const delta = Math.min(MAX_FRAME, (now - previousTime) / 1000);
  previousTime = now;
  if (game) game.frame(delta);
  else room.update(delta, 0, 0);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const status = element("p", "loading", "Ligando os computadores do prédio…");
app.append(status);
try {
  const database = await LevelDatabase.create();
  game = new Game(app, room, database, levels, saved);
  game.start();
  status.remove();
} catch (error) {
  console.error(error);
  status.textContent = "O banco de dados não carregou. Recarregue a página para tentar de novo.";
}
