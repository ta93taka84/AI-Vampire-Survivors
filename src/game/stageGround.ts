// 地域ごとの地面のタイル（草原・森・遺跡）。キャンバスに描き、区画の絵の下地に模様として敷く。
import { type Biome, seeded } from "./stageLayout";

export const GROUND_SIZE = 512; // 小さいと繰り返しの模様が目立つ

type Ctx = CanvasRenderingContext2D;

// タイルの継ぎ目で模様が切れないよう、端をまたぐものは反対側にも描く
function wrapped(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
      draw(px, py);
    }
  }
}

function mottle(c: Ctx, rnd: () => number, count: number, light: string, dark: string): void {
  const S = GROUND_SIZE;
  for (let i = 0; i < count; i++) {
    const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 60;
    const color = rnd() < 0.5 ? light : dark;
    wrapped(S, x, y, r, (px, py) => {
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
}

function meadow(c: Ctx): void {
  const rnd = seeded(7);
  const S = GROUND_SIZE;

  c.fillStyle = "#3d5a2e";
  c.fillRect(0, 0, S, S);

  // 濃淡のまだら
  for (let i = 0; i < 60; i++) {
    const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 60;
    const light = rnd() < 0.5;
    wrapped(S, x, y, r, (px, py) => {
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, light ? "rgba(110,140,70,0.14)" : "rgba(30,50,25,0.14)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // 土の露出
  for (let i = 0; i < 4; i++) {
    const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 14;
    wrapped(S, x, y, r, (px, py) => {
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(92,72,48,0.35)");
      g.addColorStop(1, "rgba(92,72,48,0)");
      c.fillStyle = g;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // 草の葉
  for (let i = 0; i < 900; i++) {
    const x = rnd() * S, y = rnd() * S, len = 3 + rnd() * 4;
    const tone = rnd();
    const color = tone < 0.4 ? "#557a3a" : tone < 0.8 ? "#4a6b33" : "#6f8f45";
    const lean = (rnd() - 0.5) * 3;
    wrapped(S, x, y, len, (px, py) => {
      c.strokeStyle = color;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + lean, py - len);
      c.stroke();
    });
  }

  // 小石
  for (let i = 0; i < 30; i++) {
    const x = rnd() * S, y = rnd() * S, r = 1.5 + rnd() * 2;
    wrapped(S, x, y, r, (px, py) => {
      c.fillStyle = "#6e6a5e";
      c.beginPath();
      c.ellipse(px, py, r * 1.3, r, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#8d887a";
      c.fillRect(px - r * 0.6, py - r * 0.6, 1, 1);
    });
  }

  // 小さな花（白・黄・薄紫）
  const flowers = ["#e8e2c8", "#e0c45a", "#b9a3d6"];
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S, y = rnd() * S;
    const color = flowers[Math.floor(rnd() * flowers.length)];
    wrapped(S, x, y, 2, (px, py) => {
      c.fillStyle = color;
      c.fillRect(px - 1, py, 1, 1);
      c.fillRect(px + 1, py, 1, 1);
      c.fillRect(px, py - 1, 1, 1);
      c.fillRect(px, py + 1, 1, 1);
      c.fillStyle = "#f3e27a";
      c.fillRect(px, py, 1, 1);
    });
  }

}

// 森：暗い苔色の地面に、落ち葉・木の根・シダ・木漏れ日
function forest(c: Ctx): void {
  const rnd = seeded(8);
  const S = GROUND_SIZE;
  c.fillStyle = "#243a20";
  c.fillRect(0, 0, S, S);
  mottle(c, rnd, 50, "rgba(60,90,45,0.25)", "rgba(10,20,10,0.3)");

  // 木漏れ日
  for (let i = 0; i < 10; i++) {
    const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 22;
    wrapped(S, x, y, r, (px, py) => {
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(220,230,140,0.16)");
      g.addColorStop(1, "rgba(220,230,140,0)");
      c.fillStyle = g;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // 木の根
  for (let i = 0; i < 8; i++) {
    const x = rnd() * S, y = rnd() * S, len = 30 + rnd() * 40, a = rnd() * Math.PI * 2;
    const bend = (rnd() - 0.5) * 30;
    wrapped(S, x, y, len + 30, (px, py) => {
      c.strokeStyle = "rgba(70,48,28,0.7)";
      c.lineWidth = 3;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(px, py);
      c.quadraticCurveTo(px + Math.cos(a) * len / 2 - Math.sin(a) * bend, py + Math.sin(a) * len / 2 + Math.cos(a) * bend,
        px + Math.cos(a) * len, py + Math.sin(a) * len);
      c.stroke();
    });
  }

  // 落ち葉
  const leaves = ["#7a5a2a", "#8f6a2e", "#6a4a24", "#7d7a35", "#9a5a2a"];
  for (let i = 0; i < 520; i++) {
    const x = rnd() * S, y = rnd() * S, color = leaves[Math.floor(rnd() * leaves.length)], a = rnd() * Math.PI;
    wrapped(S, x, y, 4, (px, py) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(px, py, 3, 1.6, a, 0, Math.PI * 2);
      c.fill();
    });
  }

  // シダ
  for (let i = 0; i < 26; i++) {
    const x = rnd() * S, y = rnd() * S;
    wrapped(S, x, y, 10, (px, py) => {
      c.strokeStyle = "#3f6a32";
      c.lineWidth = 1.5;
      for (const a of [-1.1, -0.6, -0.2, 0.2, 0.6, 1.1]) {
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + Math.sin(a) * 9, py - Math.cos(a) * 9);
        c.stroke();
      }
    });
  }
}

// 遺跡：乾いた灰茶色の土に、ひび・小石・枯れ草・敷石のかけら
function ruins(c: Ctx): void {
  const rnd = seeded(9);
  const S = GROUND_SIZE;
  c.fillStyle = "#6a604c";
  c.fillRect(0, 0, S, S);
  mottle(c, rnd, 50, "rgba(150,140,115,0.22)", "rgba(40,34,24,0.25)");

  // 地面のひび
  for (let i = 0; i < 18; i++) {
    const x = rnd() * S, y = rnd() * S;
    const pts = [[x, y]];
    for (let k = 0; k < 4; k++) pts.push([pts[k][0] + (rnd() - 0.5) * 24, pts[k][1] + (rnd() - 0.5) * 24]);
    wrapped(S, x, y, 50, (px, py) => {
      c.strokeStyle = "rgba(35,28,20,0.5)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(px, py);
      for (const [qx, qy] of pts.slice(1)) c.lineTo(qx - x + px, qy - y + py);
      c.stroke();
    });
  }

  // 敷石のかけら
  for (let i = 0; i < 16; i++) {
    const x = rnd() * S, y = rnd() * S, w = 8 + rnd() * 10, h = 6 + rnd() * 8, shade = 120 + Math.floor(rnd() * 25);
    wrapped(S, x, y, 20, (px, py) => {
      c.fillStyle = `rgb(${shade},${shade - 4},${shade - 14})`;
      c.fillRect(px, py, w, h);
      c.fillStyle = "rgba(0,0,0,0.2)";
      c.fillRect(px, py + h - 2, w, 2);
    });
  }

  // 小石
  for (let i = 0; i < 90; i++) {
    const x = rnd() * S, y = rnd() * S, r = 1 + rnd() * 2;
    wrapped(S, x, y, r, (px, py) => {
      c.fillStyle = rnd() < 0.5 ? "#857c68" : "#4e4638";
      c.beginPath();
      c.arc(px, py, r, 0, Math.PI * 2);
      c.fill();
    });
  }

  // 枯れ草
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S, y = rnd() * S;
    wrapped(S, x, y, 8, (px, py) => {
      c.strokeStyle = "#a08e55";
      c.lineWidth = 1;
      for (const a of [-0.5, -0.15, 0.2, 0.55]) {
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + Math.sin(a) * 7, py - Math.cos(a) * 7);
        c.stroke();
      }
    });
  }
}

let cache: Record<Biome, HTMLCanvasElement> | null = null;

export function groundTiles(): Record<Biome, HTMLCanvasElement> {
  if (cache) return cache;
  const make = (draw: (c: Ctx) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GROUND_SIZE;
    draw(canvas.getContext("2d")!);
    return canvas;
  };
  cache = { meadow: make(meadow), forest: make(forest), ruins: make(ruins) };
  return cache;
}
