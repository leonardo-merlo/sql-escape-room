import * as THREE from "three";
import type { FloorStyle } from "../levels/types";

type Painter = (context: CanvasRenderingContext2D, width: number, height: number) => void;

export function paintTexture(width: number, height: number, paint: Painter): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  paint(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function css(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** Writes a text in one line, shrinking the letters until it fits. */
function fitText(context: CanvasRenderingContext2D, text: string, size: number, x: number, y: number, maxWidth: number): void {
  let current = size;
  do {
    context.font = `bold ${current}px 'Trebuchet MS', sans-serif`;
    current -= 2;
  } while (context.measureText(text).width > maxWidth && current > 12);
  context.fillText(text, x, y);
}

interface Label {
  title: string;
  subtitle: string;
  color: number;
}

function paintPlate(context: CanvasRenderingContext2D, label: Label, x: number, y: number, width: number, height: number): void {
  context.fillStyle = "#f4ead2";
  context.fillRect(x, y, width, height);
  context.fillStyle = "#22262e";
  context.textAlign = "center";
  context.textBaseline = "middle";
  fitText(context, label.title, height * 0.62, x + width / 2, y + height * 0.36, width - 14);
  fitText(context, label.subtitle, height * 0.28, x + width / 2, y + height * 0.8, width - 14);
}

export function drawerFrontTexture(label: Label): THREE.CanvasTexture {
  return paintTexture(256, 256, (context, width, height) => {
    context.fillStyle = css(label.color);
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgba(0,0,0,0.28)";
    context.lineWidth = 8;
    context.strokeRect(10, 10, width - 20, height - 20);
    paintPlate(context, label, 34, 30, width - 68, 122);
  });
}

export function lockerFrontTexture(label: Label): THREE.CanvasTexture {
  return paintTexture(256, 512, (context, width, height) => {
    context.fillStyle = css(label.color);
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgba(0,0,0,0.3)";
    context.lineWidth = 8;
    context.strokeRect(12, 12, width - 24, height - 24);
    context.fillStyle = "rgba(0,0,0,0.38)";
    for (let line = 0; line < 4; line++) context.fillRect(66, 40 + line * 18, width - 132, 8);
    for (let line = 0; line < 4; line++) context.fillRect(66, height - 104 + line * 18, width - 132, 8);
    paintPlate(context, label, 24, 130, width - 48, 116);
  });
}

export function safeFrontTexture(label: Label): THREE.CanvasTexture {
  return paintTexture(256, 256, (context, width, height) => {
    context.fillStyle = "#59616f";
    context.fillRect(0, 0, width, height);
    context.fillStyle = css(label.color);
    context.fillRect(0, 0, width, 104);
    context.strokeStyle = "rgba(0,0,0,0.35)";
    context.lineWidth = 10;
    context.strokeRect(8, 8, width - 16, height - 16);
    paintPlate(context, label, 22, 18, width - 44, 92);
  });
}

export function boxFrontTexture(label: Label): THREE.CanvasTexture {
  return paintTexture(256, 160, (context, width, height) => {
    context.fillStyle = "#c69a63";
    context.fillRect(0, 0, width, height);
    context.fillStyle = css(label.color);
    context.fillRect(0, height - 26, width, 26);
    paintPlate(context, label, 44, 14, width - 88, 106);
  });
}

export function monitorTexture(label: Label): THREE.CanvasTexture {
  return paintTexture(320, 224, (context, width, height) => {
    context.fillStyle = "#101a2b";
    context.fillRect(0, 0, width, height);
    context.fillStyle = css(label.color);
    context.beginPath();
    context.arc(width / 2, 66, 34, 0, Math.PI * 2);
    context.ellipse(width / 2, 154, 66, 48, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(255,255,255,0.05)";
    for (let y = 0; y < height; y += 6) context.fillRect(0, y, width, 2);
    context.fillStyle = "#e8f1ff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    fitText(context, label.title, 42, width / 2, 178, width - 20);
    fitText(context, label.subtitle, 24, width / 2, 208, width - 20);
  });
}

export function rackFrontTexture(label: Label): THREE.CanvasTexture {
  return paintTexture(256, 512, (context, width, height) => {
    context.fillStyle = "#1a2130";
    context.fillRect(0, 0, width, height);
    for (let row = 0; row < 9; row++) {
      const y = 150 + row * 38;
      context.fillStyle = "#2b364c";
      context.fillRect(18, y, width - 36, 30);
      for (let light = 0; light < 5; light++) {
        context.fillStyle = (row * 3 + light * 5) % 4 === 0 ? "#ffb53d" : "#58e0a5";
        context.fillRect(30 + light * 16, y + 11, 8, 8);
      }
      context.fillStyle = "#455370";
      context.fillRect(128, y + 10, 92, 4);
      context.fillRect(128, y + 18, 92, 4);
    }
    paintPlate(context, label, 18, 20, width - 36, 112);
  });
}

export function positionBadgeTexture(position: number): THREE.CanvasTexture {
  return paintTexture(128, 128, (context, width, height) => {
    context.beginPath();
    context.arc(width / 2, height / 2, 56, 0, Math.PI * 2);
    context.fillStyle = position === 1 ? "#ffcf5c" : "#fff6df";
    context.fill();
    context.lineWidth = 8;
    context.strokeStyle = "#22262e";
    context.stroke();
    context.fillStyle = "#22262e";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "bold 54px 'Trebuchet MS', sans-serif";
    context.fillText(`${position}º`, width / 2, height / 2 + 4);
  });
}

export function glowTexture(): THREE.CanvasTexture {
  return paintTexture(128, 128, (context, width, height) => {
    const gradient = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.4, "rgba(255,255,255,0.45)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  });
}

function paintWood(context: CanvasRenderingContext2D, width: number, height: number): void {
  const tones = ["#8d6242", "#96694a", "#84593b", "#9c7050"];
  const plank = 64;
  for (let row = 0; row * plank < height; row++) {
    const offset = (row * 137) % 256;
    for (let x = -offset, index = row; x < width; x += 256, index++) {
      context.fillStyle = tones[(index * 7 + row * 3) % tones.length] ?? "#8d6242";
      context.fillRect(x, row * plank, 256, plank);
      context.fillStyle = "rgba(40,22,12,0.4)";
      context.fillRect(x, row * plank, 2, plank);
    }
    context.fillStyle = "rgba(40,22,12,0.4)";
    context.fillRect(0, row * plank, width, 2);
  }
}

function paintSquares(tones: string[], size: number, joint: string): Painter {
  return (context, width, height) => {
    for (let row = 0; row * size < height; row++) {
      for (let column = 0; column * size < width; column++) {
        context.fillStyle = tones[(row + column) % tones.length] ?? "#888888";
        context.fillRect(column * size, row * size, size, size);
        context.strokeStyle = joint;
        context.lineWidth = 3;
        context.strokeRect(column * size, row * size, size, size);
      }
    }
  };
}

function paintParquet(context: CanvasRenderingContext2D, width: number, height: number): void {
  const tones = ["#7c4a35", "#86523b", "#70412e"];
  const size = 128;
  for (let row = 0; row * size < height; row++) {
    for (let column = 0; column * size < width; column++) {
      const isTurned = (row + column) % 2 === 1;
      for (let slat = 0; slat < 4; slat++) {
        context.fillStyle = tones[(slat + row + column * 2) % tones.length] ?? "#7c4a35";
        const x = column * size + (isTurned ? slat * 32 : 0);
        const y = row * size + (isTurned ? 0 : slat * 32);
        const [slatWidth, slatHeight] = isTurned ? [32, size] : [size, 32];
        context.fillRect(x, y, slatWidth, slatHeight);
        context.strokeStyle = "rgba(20,8,4,0.45)";
        context.lineWidth = 2;
        context.strokeRect(x, y, slatWidth, slatHeight);
      }
    }
  }
}

/** Raised metal floor of a server room: plates with small holes. */
function paintPlates(context: CanvasRenderingContext2D, width: number, height: number): void {
  const size = 128;
  for (let row = 0; row * size < height; row++) {
    for (let column = 0; column * size < width; column++) {
      const x = column * size;
      const y = row * size;
      context.fillStyle = (row + column) % 2 === 0 ? "#6a7488" : "#616b7e";
      context.fillRect(x, y, size, size);
      context.strokeStyle = "rgba(14,18,28,0.75)";
      context.lineWidth = 4;
      context.strokeRect(x, y, size, size);
      if ((row * 3 + column) % 4 !== 0) continue;
      context.fillStyle = "rgba(14,18,28,0.6)";
      for (let hole = 0; hole < 36; hole++) context.fillRect(x + 20 + (hole % 6) * 16, y + 20 + Math.floor(hole / 6) * 16, 8, 8);
    }
  }
}

const FLOOR_PAINTERS: Record<FloorStyle, Painter> = {
  wood: paintWood,
  parquet: paintParquet,
  carpet: paintSquares(["#7c86a0", "#747e98"], 128, "rgba(20,24,40,0.2)"),
  tile: paintSquares(["#d9d1bd", "#a9b3ac"], 128, "rgba(60,60,60,0.35)"),
  stone: paintSquares(["#cdbfae", "#c4b5a2", "#d3c7b7"], 256, "rgba(90,70,60,0.4)"),
  plates: paintPlates,
};

/** One repetition covers a square of the floor; the floor itself says how many times it repeats. */
export function floorTexture(style: FloorStyle): THREE.CanvasTexture {
  const texture = paintTexture(1024, 1024, FLOOR_PAINTERS[style]);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

const NIGHT = "#0d1326";

/** Outside wall with windows, which fades into the night on the way down. */
export function facadeTexture(width: number, height: number, color: number, name: string): THREE.CanvasTexture {
  const scale = 56;
  return paintTexture(Math.round(width * scale), Math.round(height * scale), (context, pixelWidth, pixelHeight) => {
    context.fillStyle = css(color);
    context.fillRect(0, 0, pixelWidth, pixelHeight);
    context.fillStyle = "rgba(10,14,30,0.55)";
    context.fillRect(0, 0, pixelWidth, pixelHeight);
    const columns = Math.max(1, Math.floor(width / 1.7));
    const step = pixelWidth / columns;
    for (let column = 0; column < columns; column++) {
      const isLit = (column * 7 + Math.round(width)) % 5 < 2;
      context.fillStyle = isLit ? "#e9b968" : "#1d2745";
      context.fillRect(column * step + step * 0.22, 1.25 * scale, step * 0.56, 1.35 * scale);
      context.fillStyle = "rgba(10,14,30,0.6)";
      context.fillRect(column * step + step * 0.49, 1.25 * scale, step * 0.03, 1.35 * scale);
    }
    context.fillStyle = "rgba(10,14,30,0.5)";
    context.fillRect(0, 0, pixelWidth, 0.82 * scale);
    if (name) {
      context.fillStyle = "#ffe2a3";
      context.textAlign = "left";
      context.textBaseline = "middle";
      context.font = `bold ${Math.round(0.5 * scale)}px 'Trebuchet MS', sans-serif`;
      context.fillText(name, 0.5 * scale, 0.43 * scale);
    }
    const fade = context.createLinearGradient(0, pixelHeight * 0.25, 0, pixelHeight);
    fade.addColorStop(0, "rgba(13,19,38,0)");
    fade.addColorStop(0.85, NIGHT);
    fade.addColorStop(1, NIGHT);
    context.fillStyle = fade;
    context.fillRect(0, 0, pixelWidth, pixelHeight);
  });
}

export function rugTexture(color: string, line: string): THREE.CanvasTexture {
  return paintTexture(512, 384, (context, width, height) => {
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = line;
    context.lineWidth = 8;
    context.strokeRect(22, 22, width - 44, height - 44);
    context.lineWidth = 3;
    context.strokeRect(40, 40, width - 80, height - 80);
  });
}

export function skylineTexture(): THREE.CanvasTexture {
  return paintTexture(512, 256, (context, width, height) => {
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#101a3c");
    sky.addColorStop(1, "#4a5794");
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#fdf4d4";
    context.beginPath();
    context.arc(410, 58, 26, 0, Math.PI * 2);
    context.fill();
    for (let index = 0; index < 12; index++) {
      const buildingHeight = 70 + ((index * 53) % 100);
      const left = index * 44;
      context.fillStyle = index % 2 === 0 ? "#141a30" : "#1b2340";
      context.fillRect(left, height - buildingHeight, 42, buildingHeight);
      for (let y = height - buildingHeight + 10; y < height - 8; y += 16) {
        for (let x = left + 7; x < left + 36; x += 12) {
          if ((x * 13 + y * 7 + index) % 5 < 2) {
            context.fillStyle = "#ffd98a";
            context.fillRect(x, y, 6, 8);
          }
        }
      }
    }
  });
}

export function boardTexture(): THREE.CanvasTexture {
  return paintTexture(512, 384, (context, width, height) => {
    context.fillStyle = "#b98a57";
    context.fillRect(0, 0, width, height);
    const notes: [number, number, number, string, number][] = [
      [40, 40, 120, "#f6e7a1", -0.06],
      [200, 30, 150, "#fffdf2", 0.04],
      [380, 60, 100, "#a9d8c4", 0.08],
      [70, 210, 130, "#fffdf2", 0.05],
      [350, 210, 120, "#f3b7a0", -0.05],
      [215, 205, 115, "#ffe45c", -0.03],
    ];
    for (const [x, y, size, color, angle] of notes) {
      context.save();
      context.translate(x + size / 2, y + size / 2);
      context.rotate(angle);
      context.fillStyle = color;
      context.fillRect(-size / 2, -size / 2, size, size);
      context.fillStyle = "rgba(40,40,60,0.55)";
      for (let line = 0; line < 4; line++) {
        context.fillRect(-size / 2 + 14, -size / 2 + 26 + line * 20, size - 28 - (line % 2) * 22, 5);
      }
      context.fillStyle = "#c4473f";
      context.beginPath();
      context.arc(0, -size / 2 + 8, 7, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  });
}

export function screenTexture(): THREE.CanvasTexture {
  return paintTexture(256, 160, (context, width, height) => {
    context.fillStyle = "#0d2a2c";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#7ff0c8";
    context.font = "bold 24px Consolas, monospace";
    context.fillText("> SELECT", 22, 46);
    context.fillText("  FROM", 22, 80);
    context.fillRect(22, 104, 14, 24);
  });
}

export function exitSignTexture(text: string): THREE.CanvasTexture {
  return paintTexture(256, 96, (context, width, height) => {
    context.fillStyle = "#0f4a35";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#c9ffe6";
    context.textAlign = "center";
    context.textBaseline = "middle";
    fitText(context, text, 60, width / 2, height / 2 + 4, width - 24);
  });
}
