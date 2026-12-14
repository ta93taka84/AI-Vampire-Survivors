// ステージ（背景）。草原のタイルと、開始地点を東西に貫く石畳の道。
// 画像ファイルは使わず、起動時にキャンバスへ一度だけ描いてテクスチャにする。
import Phaser from "phaser";

const GRASS_KEY = "stage-grass";
const ROAD_KEY = "stage-road";
const GRASS_SIZE = 512; // 小さいと繰り返しの模様が目立つ
const ROAD_W = 128;
const ROAD_H = 96; // 道幅（ワールド座標）

// 毎回同じ模様になるよう、乱数は種で固定する
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

function makeGrass(scene: Phaser.Scene): void {
  if (scene.textures.exists(GRASS_KEY)) return;
  const tex = scene.textures.createCanvas(GRASS_KEY, GRASS_SIZE, GRASS_SIZE)!;
  const c = tex.getContext();
  const rnd = seeded(7);
  const S = GRASS_SIZE;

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
  tex.refresh();
}

function makeRoad(scene: Phaser.Scene): void {
  if (scene.textures.exists(ROAD_KEY)) return;
  const tex = scene.textures.createCanvas(ROAD_KEY, ROAD_W, ROAD_H)!;
  const c = tex.getContext();
  const rnd = seeded(11);

  // 目地（石と石のすき間）
  c.fillStyle = "#3b3529";
  c.fillRect(0, 0, ROAD_W, ROAD_H);

  // 石を段ごとにずらして並べる。各段の石幅の合計をタイル幅ちょうどにし、
  // 右端からはみ出した石は左端にも描くことで、タイルの継ぎ目を消す
  const rowH = 16;
  for (let row = 0; row * rowH < ROAD_H; row++) {
    const y = row * rowH;
    const widths: number[] = [];
    let total = 0;
    while (total < ROAD_W) {
      const w = Math.min(18 + Math.floor(rnd() * 10), ROAD_W - total);
      if (ROAD_W - total - w < 12) { widths.push(ROAD_W - total); break; } // 細すぎる石を作らない
      widths.push(w);
      total += w;
    }
    let x = row % 2 ? 11 : 0;
    for (const w of widths) {
      const shade = 96 + Math.floor(rnd() * 24); // キャラより目立たないよう少し暗め
      for (const sx of [x, x - ROAD_W]) {
        c.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
        c.beginPath();
        c.roundRect(sx + 1, y + 1, w - 2, rowH - 2, 4);
        c.fill();
        // 上側のハイライトと下側の影で立体感を出す
        c.fillStyle = "rgba(255,245,220,0.12)";
        c.fillRect(sx + 3, y + 2, w - 6, 2);
        c.fillStyle = "rgba(0,0,0,0.18)";
        c.fillRect(sx + 3, y + rowH - 4, w - 6, 2);
      }
      x += w;
    }
  }
  // 道の縁（草との境目）を少し暗く
  const edge = c.createLinearGradient(0, 0, 0, ROAD_H);
  edge.addColorStop(0, "rgba(30,40,20,0.5)");
  edge.addColorStop(0.1, "rgba(0,0,0,0)");
  edge.addColorStop(0.9, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(30,40,20,0.5)");
  c.fillStyle = edge;
  c.fillRect(0, 0, ROAD_W, ROAD_H);
  tex.refresh();
}

export class Stage {
  private grass: Phaser.GameObjects.TileSprite;
  private road: Phaser.GameObjects.TileSprite;

  constructor(scene: Phaser.Scene) {
    makeGrass(scene);
    makeRoad(scene);
    this.grass = scene.add.tileSprite(0, 0, 1, 1, GRASS_KEY).setOrigin(0, 0).setDepth(-10);
    this.road = scene.add.tileSprite(0, -ROAD_H / 2, 1, ROAD_H, ROAD_KEY).setOrigin(0, 0).setDepth(-9);
  }

  // 見えている範囲（ワールド座標）だけを覆うように毎フレーム合わせる
  update(left: number, top: number, width: number, height: number): void {
    const x = Math.floor(left) - 1;
    const y = Math.floor(top) - 1;
    const w = Math.ceil(width) + 2;
    const h = Math.ceil(height) + 2;
    this.grass.setPosition(x, y).setSize(w, h);
    this.grass.setTilePosition(x, y);
    this.road.setX(x).setSize(w, ROAD_H);
    this.road.setTilePosition(x, 0);
  }
}
