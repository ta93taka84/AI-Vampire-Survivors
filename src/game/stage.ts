// ステージ（背景）。草原のタイルを下地に、区画ごとに自動生成した道と置物を重ねる。
// 画像ファイルは使わず、キャンバスに描いてテクスチャにする。置物は見た目だけで当たり判定はない。
// 開始地点から離れるほど 草原 → 森 → 遺跡 と景色が変わる。
import Phaser from "phaser";
import { biomeWeights, CHUNK, chunkLayout, chunkOf, hash, seeded } from "./stageLayout";
import { drawProp, drawRoads } from "./stageProps";

const GRASS_KEY = "stage-grass";
const GRASS_SIZE = 512; // 小さいと繰り返しの模様が目立つ
// 木の葉などが区画の外へはみ出しても切れないよう、区画の絵は周りに余白を持たせる
const PAD = 72;
const MAX_CHUNKS = 48; // これを超えたら遠い区画の絵から捨てる

// 地域ごとの地面の色合い（草原の絵に掛ける色）
const GROUND_TINT = { meadow: [255, 255, 255], forest: [170, 195, 165], ruins: [205, 195, 170] } as const;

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

interface ChunkView { key: string; image: Phaser.GameObjects.Image; cx: number; cy: number }

export class Stage {
  private grass: Phaser.GameObjects.TileSprite;
  private chunks = new Map<string, ChunkView>();

  constructor(private scene: Phaser.Scene) {
    makeGrass(scene);
    this.grass = scene.add.tileSprite(0, 0, 1, 1, GRASS_KEY).setOrigin(0, 0).setDepth(-10);
    // 前回のプレイで作った区画の絵が残っていれば消す（シーンの作り直しで画像だけ消えるため）
    for (const key of scene.textures.getTextureKeys()) if (key.startsWith("chunk:")) scene.textures.remove(key);
  }

  // 見えている範囲（ワールド座標）に合わせて、下地と区画の絵を用意する
  update(left: number, top: number, width: number, height: number): void {
    const x = Math.floor(left) - 1;
    const y = Math.floor(top) - 1;
    const w = Math.ceil(width) + 2;
    const h = Math.ceil(height) + 2;
    this.grass.setPosition(x, y).setSize(w, h);
    this.grass.setTilePosition(x, y);

    const cxMid = left + width / 2, cyMid = top + height / 2;
    const bw = biomeWeights(cxMid, cyMid);
    const tint = [0, 1, 2].map((i) =>
      Math.round(GROUND_TINT.meadow[i] * bw.meadow + GROUND_TINT.forest[i] * bw.forest + GROUND_TINT.ruins[i] * bw.ruins));
    this.grass.setTint((tint[0] << 16) | (tint[1] << 8) | tint[2]);

    const a = chunkOf(left - PAD, top - PAD);
    const b = chunkOf(left + width + PAD, top + height + PAD);
    for (let cy = a.cy; cy <= b.cy; cy++) {
      for (let cx = a.cx; cx <= b.cx; cx++) this.ensure(cx, cy);
    }
    this.evict(chunkOf(cxMid, cyMid));
  }

  private ensure(cx: number, cy: number): void {
    const key = `chunk:${cx},${cy}`;
    if (this.chunks.has(key)) return;
    const layout = chunkLayout(cx, cy);
    const tex = this.scene.textures.createCanvas(key, CHUNK + PAD * 2, CHUNK + PAD * 2)!;
    const c = tex.getContext();
    c.translate(PAD, PAD);
    drawRoads(c, layout.roads, seeded(hash(cx, cy, 33)));
    for (const p of layout.props) drawProp(c, p);
    tex.refresh();
    const image = this.scene.add.image(layout.origin.x - PAD, layout.origin.y - PAD, key)
      .setOrigin(0, 0)
      // 下の区画ほど手前に描く（下の区画の木が上の区画へはみ出しても自然に重なる）
      .setDepth(-9 + cy * 1e-4);
    this.chunks.set(key, { key, image, cx, cy });
  }

  private evict(center: { cx: number; cy: number }): void {
    if (this.chunks.size <= MAX_CHUNKS) return;
    const far = [...this.chunks.values()].sort((p, q) =>
      Math.hypot(q.cx - center.cx, q.cy - center.cy) - Math.hypot(p.cx - center.cx, p.cy - center.cy));
    for (const v of far.slice(0, this.chunks.size - MAX_CHUNKS)) {
      v.image.destroy();
      this.scene.textures.remove(v.key);
      this.chunks.delete(v.key);
    }
  }
}
