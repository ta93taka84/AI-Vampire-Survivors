// ステージ（背景）。区画ごとに、地面・道・置物を1枚のキャンバスに描いて並べる。
// 画像ファイルは使わない。置物は見た目だけで当たり判定はない。
// 開始地点から離れるほど 草原 → 森 → 遺跡 と地面と置物が変わる。
import Phaser from "phaser";
import { groundTiles } from "./stageGround";
import { BIOME_RANGE, biomeWeights, type Biome, CHUNK, chunkLayout, chunkOf, hash, seeded } from "./stageLayout";
import { drawProp, drawRoads } from "./stageProps";

// 木の葉などが区画の外へはみ出しても切れないよう、区画の絵は周りに余白を持たせる
const PAD = 72;
const MAX_CHUNKS = 32; // これを超えたら遠い区画の絵から捨てる（1枚あたり約1.7MB）
// 地域名を切り替える割合。境目で行き来しても名前が何度も出ないよう、少し余裕を持たせる
const AREA_SWITCH = 0.6;

const smoothStops = 8;
// 区画の絵の端は拡大縮小で半透明になり、背景色が細い線として透ける。地面だけ少し外まで描いて隣と重ねる
const BLEED = 2;
const LAYER = CHUNK + BLEED * 2;

// 開始地点を中心に、距離 from → to で 0 → 1 になる半透明の円を作る（地域の混ざり具合）
function ringMask(c: CanvasRenderingContext2D, from: number, to: number): CanvasGradient {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, to);
  g.addColorStop(0, "rgba(0,0,0,0)");
  for (let i = 0; i <= smoothStops; i++) {
    const t = i / smoothStops;
    const d = from + (to - from) * t;
    g.addColorStop(d / to, `rgba(0,0,0,${t * t * (3 - 2 * t)})`);
  }
  return g;
}

interface ChunkView { key: string; image: Phaser.GameObjects.Image; cx: number; cy: number }

export class Stage {
  private chunks = new Map<string, ChunkView>();
  private layer = document.createElement("canvas"); // 地域の地面を混ぜるための作業用
  private area: Biome | null = null;

  constructor(private scene: Phaser.Scene) {
    this.layer.width = this.layer.height = LAYER;
    // 前回のプレイで作った区画の絵が残っていれば消す（シーンの作り直しで画像だけ消えるため）
    for (const key of scene.textures.getTextureKeys()) if (key.startsWith("chunk:")) scene.textures.remove(key);
  }

  // 見えている範囲（ワールド座標）に区画の絵を用意する。
  // 地域が切り替わったら、その地域を返す（地域名の表示用）。最初の呼び出しでは開始地点の地域を返す
  update(left: number, top: number, width: number, height: number, player: { x: number; y: number }): Biome | null {
    const a = chunkOf(left - PAD, top - PAD);
    const b = chunkOf(left + width + PAD, top + height + PAD);
    for (let cy = a.cy; cy <= b.cy; cy++) {
      for (let cx = a.cx; cx <= b.cx; cx++) this.ensure(cx, cy);
    }
    this.evict(chunkOf(left + width / 2, top + height / 2));

    const w = biomeWeights(player.x, player.y);
    const next = (Object.keys(w) as Biome[]).find((k) => w[k] >= AREA_SWITCH);
    if (next && next !== this.area) {
      this.area = next;
      return next;
    }
    return null;
  }

  private ensure(cx: number, cy: number): void {
    const key = `chunk:${cx},${cy}`;
    if (this.chunks.has(key)) return;
    const layout = chunkLayout(cx, cy);
    const tex = this.scene.textures.createCanvas(key, CHUNK + PAD * 2, CHUNK + PAD * 2)!;
    const c = tex.getContext();
    c.translate(PAD, PAD);
    this.drawGround(c, layout.origin);
    drawRoads(c, layout.roads, seeded(hash(cx, cy, 33)));
    for (const p of layout.props) drawProp(c, p);
    tex.refresh();
    const image = this.scene.add.image(layout.origin.x - PAD, layout.origin.y - PAD, key)
      .setOrigin(0, 0)
      // 下の区画ほど手前に描く（下の区画の木が上の区画へはみ出しても自然に重なる）
      .setDepth(-9 + cy * 1e-4 + cx * 1e-7);
    this.chunks.set(key, { key, image, cx, cy });
  }

  // 地面：草原の上に、森・遺跡の地面を開始地点からの距離に応じた濃さで重ねる。
  // 模様も混ざり具合もワールド座標で決めるので、区画の境目に継ぎ目が出ない
  private drawGround(c: CanvasRenderingContext2D, origin: { x: number; y: number }): void {
    const tiles = groundTiles();
    const fill = (ctx: CanvasRenderingContext2D, tile: HTMLCanvasElement) => {
      ctx.save();
      ctx.translate(-origin.x, -origin.y);
      ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
      ctx.fillRect(origin.x - BLEED, origin.y - BLEED, LAYER, LAYER);
      ctx.restore();
    };
    fill(c, tiles.meadow);

    // 区画の中で開始地点に一番近い所と遠い所の距離
    const nx = Math.max(origin.x, Math.min(0, origin.x + CHUNK));
    const ny = Math.max(origin.y, Math.min(0, origin.y + CHUNK));
    const near = Math.hypot(nx, ny);
    const far = Math.max(...[[0, 0], [CHUNK, 0], [0, CHUNK], [CHUNK, CHUNK]].map(([dx, dy]) => Math.hypot(origin.x + dx, origin.y + dy)));

    const lc = this.layer.getContext("2d")!;
    for (const biome of ["forest", "ruins"] as const) {
      const { from, to } = BIOME_RANGE[biome];
      if (far <= from) continue; // この区画にはまだ混ざらない
      if (near >= to) { fill(c, tiles[biome]); continue; } // 区画全体がこの地域
      // 作業用キャンバスは区画の左上から BLEED だけ外側を原点にする
      lc.setTransform(1, 0, 0, 1, BLEED, BLEED);
      lc.globalCompositeOperation = "source-over";
      lc.clearRect(-BLEED, -BLEED, LAYER, LAYER);
      fill(lc, tiles[biome]);
      lc.globalCompositeOperation = "destination-in";
      lc.save();
      lc.translate(-origin.x, -origin.y);
      lc.fillStyle = ringMask(lc, from, to);
      lc.fillRect(origin.x - BLEED, origin.y - BLEED, LAYER, LAYER);
      lc.restore();
      c.drawImage(this.layer, -BLEED, -BLEED);
    }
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
