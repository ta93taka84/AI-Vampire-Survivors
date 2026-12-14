// 主人公と敵のドット絵（64×64）。部品を図形で描いてからドット絵に変換する（pixelArt.ts）。
// 絵はすべて右向き。左を向くときは左右反転して使う。
// 歩き（羽ばたき・伸び縮み）は4コマ。主人公だけ、立ち止まったときの呼吸2コマもある。
import type Phaser from "phaser";
import {
  beginPaint, type Ctx, ellipse, finalizePixels, line, poly, px, type Ramp,
  shadedEllipse, shadedPoly, usedColors,
} from "./pixelArt";

export const SPRITE_SIZE = 64;
export const SPRITE_SCALE = 1; // 64×64 をそのままの大きさで表示する

export const PLAYER_SPRITE = "mage";
// 出現時刻（分）ごとの敵の種類。添字 = 分（4分以降は最後のまま）
export const ENEMY_SPRITES = ["slime", "bat", "goblin", "skeleton", "knight"] as const;
export type SpriteName = typeof PLAYER_SPRITE | (typeof ENEMY_SPRITES)[number];
export type AnimName = "walk" | "idle";

export const WALK_FRAMES = 4;
export const IDLE_FRAMES = 2;
// 1秒あたりのコマ数。羽ばたきは歩きより速く
export const ANIM_FPS: Record<SpriteName, number> = { mage: 8, slime: 6, bat: 12, goblin: 9, skeleton: 8, knight: 7 };
export const IDLE_FPS = 2;

// 色（暗, 中, 明, ハイライト）
const R = {
  robe: ["#232b57", "#384c8c", "#5670bb", "#86a0de"],
  robeTrim: ["#7a5a22", "#bf923a", "#e3be5c", "#fff0a8"],
  skin: ["#a8704e", "#d99f78", "#f0c49c", "#ffe4c8"],
  wood: ["#432a16", "#6a4324", "#8f5f38", "#b07c4e"],
  crystal: ["#2478b0", "#4cc0ee", "#a2e8ff", "#ffffff"],
  boot: ["#1e140e", "#38281c", "#523d2a", "#6a543e"],
  slime: ["#2a6e34", "#46a64c", "#78cf66", "#ccffb8"],
  batWing: ["#25142f", "#432758", "#634080", "#8462a4"],
  batBody: ["#341c42", "#58367a", "#7a55a0", "#a284c6"],
  goblin: ["#3a6420", "#5a9432", "#80bc48", "#b2df78"],
  tunic: ["#432817", "#694126", "#8c5a37", "#ad774b"],
  bone: ["#857e68", "#c4bca2", "#e4ddc6", "#fffbea"],
  steel: ["#363a4a", "#5a6074", "#868ea4", "#c6cede"],
  plume: ["#5e1520", "#a02536", "#cc4658", "#ef7a88"],
  blade: ["#646a7a", "#a4acbc", "#d6dce6", "#ffffff"],
  gold: ["#7a5a22", "#bf923a", "#e3be5c", "#fff0a8"],
} as const satisfies Record<string, Ramp>;

const DARK = "#1a1424";

// 歩きのコマごとの足の出し方と上下の揺れ
function walkPose(i: number): { legA: number; legB: number; bob: number } {
  const legA = [3, 0, -3, 0][i % 4];
  return { legA, legB: -legA, bob: [0, -1, 0, -1][i % 4] };
}

function mage(c: Ctx, anim: AnimName, i: number): void {
  const walk = anim === "walk";
  const { legA, legB, bob: wbob } = walk ? walkPose(i) : { legA: 0, legB: 0, bob: 0 };
  const bob = walk ? wbob : i % 2; // 立ち止まり中は息をするように上下
  const hem = legA * 0.4;
  // 足
  shadedEllipse(c, 27 + legA, 60, 4.5, 2.6, R.boot, 1);
  shadedEllipse(c, 37 + legB, 60, 4.5, 2.6, R.boot, 1);
  // 奥の腕
  shadedEllipse(c, 22, 40 + bob, 4, 7, R.robe);
  // ローブ
  shadedPoly(c, [[24, 28 + bob], [40, 28 + bob], [47 + hem, 59], [17 + hem, 59]], R.robe, 3);
  // 裾の縁取りと帯（縦の線を入れると帯と十字に見えるので、裾だけにする）
  shadedPoly(c, [[18.6 + hem, 55], [45.4 + hem, 55], [47 + hem, 59], [17 + hem, 59]], R.robeTrim, 1);
  shadedPoly(c, [[21, 41 + bob], [43, 41 + bob], [43.5, 44 + bob], [20.5, 44 + bob]], R.robeTrim, 1);
  px(c, 31, 41 + bob, 3, 3, R.crystal[1]); // 帯の宝石
  // 杖
  line(c, 49, 14 + bob, 49, 61, 2.6, R.wood[1]);
  line(c, 48.4, 14 + bob, 48.4, 60, 1, R.wood[2]);
  // 杖の先の結晶
  shadedPoly(c, [[49, 3 + bob], [54, 10 + bob], [49, 17 + bob], [44, 10 + bob]], R.crystal, 2);
  px(c, 47, 7 + bob, 1, 2, "#ffffff");
  // 前の腕と手
  shadedEllipse(c, 43, 38 + bob, 4.5, 6.5, R.robe);
  shadedEllipse(c, 45.5, 42 + bob, 2.4, 2.6, R.robeTrim, 1); // 袖口
  shadedEllipse(c, 47.5, 41 + bob, 3, 3, R.skin, 1);
  // フード（後ろにとがった先）
  shadedPoly(c, [[22, 18 + bob], [9, 13 + bob], [16, 10 + bob], [26, 12 + bob]], R.robe, 2);
  shadedEllipse(c, 32, 21 + bob, 11.5, 11, R.robe, 3);
  // 顔（フードの影の中）
  ellipse(c, 36, 23 + bob, 7, 7.5, R.robe[0]);
  shadedEllipse(c, 37, 24 + bob, 5, 5.5, R.skin, 2);
  px(c, 36, 23 + bob, 1, 2, DARK);
  px(c, 40, 23 + bob, 1, 2, DARK);
  // フードの縁
  shadedPoly(c, [[28, 15 + bob], [32, 14 + bob], [30, 31 + bob], [27, 30 + bob]], R.robe, 1);
}

function slime(c: Ctx, i: number): void {
  // 伸び縮み：横に広がると低く、縦に伸びると細く
  const [sx, sy] = [[1, 1], [1.12, 0.86], [1, 1], [0.9, 1.12]][i % 4];
  const rx = 20 * sx, ry = 17 * sy;
  const cy = 61 - ry;
  c.save();
  c.beginPath();
  c.rect(0, 0, 64, 61.5); // 底は平ら
  c.clip();
  shadedEllipse(c, 32, cy + 2, rx, ry + 2, R.slime, 3);
  c.restore();
  // 中の核と泡
  ellipse(c, 30, cy + ry * 0.55, rx * 0.35, ry * 0.3, R.slime[0]);
  px(c, 22, cy + ry * 0.6, 2, 2, R.slime[2]);
  px(c, 41, cy + ry * 0.75, 2, 2, R.slime[2]);
  // てかり
  ellipse(c, 24, cy - ry * 0.35, rx * 0.22, ry * 0.16, R.slime[3]);
  px(c, 31, cy - ry * 0.6, 2, 1, R.slime[3]);
  // 目と口
  const ey = cy - ry * 0.05;
  ellipse(c, 36, ey, 2.2, 3.2, DARK);
  ellipse(c, 44, ey, 2.2, 3.2, DARK);
  px(c, 35, ey - 2, 1, 1, "#ffffff");
  px(c, 43, ey - 2, 1, 1, "#ffffff");
  px(c, 39, ey + 4, 3, 1, DARK);
}

function bat(c: Ctx, i: number): void {
  const h = [14, 4, -9, 4][i % 4]; // 羽の先の高さ
  const by = [0, 1, 3, 1][i % 4]; // 羽ばたきに合わせて体も上下
  const wing = (dir: 1 | -1) => {
    const x = (v: number) => 32 + dir * v;
    const pts: [number, number][] = [
      [x(5), 26 + by], [x(14), 20 + by - h * 0.5], [x(28), 18 + by - h], [x(29), 30 + by - h * 0.4],
      [x(24), 28 + by - h * 0.2], [x(20), 35 + by - h * 0.1], [x(15), 31 + by], [x(10), 36 + by], [x(5), 33 + by],
    ];
    shadedPoly(c, pts, R.batWing, 2);
    // 羽の骨
    line(c, x(6), 28 + by, x(28), 18 + by - h, 1.2, R.batBody[1]);
    line(c, x(14), 22 + by - h * 0.5, x(20), 34 + by - h * 0.1, 1, R.batBody[1]);
  };
  wing(-1);
  wing(1);
  // 耳
  shadedPoly(c, [[27, 22 + by], [25, 12 + by], [31, 19 + by]], R.batBody, 1);
  shadedPoly(c, [[37, 22 + by], [39, 12 + by], [33, 19 + by]], R.batBody, 1);
  // 体
  shadedEllipse(c, 32, 29 + by, 8, 10, R.batBody, 2);
  // 目と牙
  px(c, 28, 26 + by, 2, 2, "#ff4a3a");
  px(c, 34, 26 + by, 2, 2, "#ff4a3a");
  px(c, 28, 26 + by, 1, 1, "#ffd0c0");
  px(c, 34, 26 + by, 1, 1, "#ffd0c0");
  px(c, 29, 32 + by, 1, 2, "#f4f0e8");
  px(c, 34, 32 + by, 1, 2, "#f4f0e8");
}

function goblin(c: Ctx, i: number): void {
  const { legA, legB, bob } = walkPose(i);
  // 足
  shadedPoly(c, [[26, 48], [31, 48], [30 + legA, 59], [25 + legA, 59]], R.goblin, 1);
  shadedPoly(c, [[33, 48], [38, 48], [39 + legB, 59], [34 + legB, 59]], R.goblin, 1);
  shadedEllipse(c, 27 + legA, 60, 4, 2.2, R.boot, 1);
  shadedEllipse(c, 37 + legB, 60, 4, 2.2, R.boot, 1);
  // 奥の腕
  shadedEllipse(c, 21, 40 + bob, 3, 6, R.goblin, 1);
  // 体（ぼろの上着）
  shadedPoly(c, [[23, 33 + bob], [41, 33 + bob], [44, 50], [40, 48], [36, 51], [31, 48], [26, 51], [20, 50]], R.tunic, 2);
  px(c, 22, 44 + bob, 21, 3, R.boot[1]);
  px(c, 31, 44 + bob, 3, 3, R.gold[2]);
  // 頭
  shadedPoly(c, [[24, 22 + bob], [9, 15 + bob], [14, 23 + bob], [24, 28 + bob]], R.goblin, 1); // 奥の耳
  shadedEllipse(c, 33, 24 + bob, 11, 9.5, R.goblin, 3);
  shadedPoly(c, [[41, 21 + bob], [56, 14 + bob], [52, 22 + bob], [42, 28 + bob]], R.goblin, 1); // 手前の耳
  shadedEllipse(c, 42, 28 + bob, 3.5, 2.6, R.goblin, 1); // 鼻
  // 目・眉・口
  px(c, 34, 22 + bob, 3, 2, "#ffd84a");
  px(c, 39, 22 + bob, 3, 2, "#ffd84a");
  px(c, 36, 22 + bob, 1, 2, DARK);
  px(c, 41, 22 + bob, 1, 2, DARK);
  px(c, 33, 20 + bob, 4, 1, R.goblin[0]);
  px(c, 38, 20 + bob, 4, 1, R.goblin[0]);
  px(c, 33, 31 + bob, 7, 1, DARK);
  px(c, 35, 32 + bob, 1, 1, "#f0e6c0");
  // 前の腕と短剣
  poly(c, [[47, 39 + bob], [56, 28 + bob], [57, 29.5 + bob], [48.5, 41 + bob]], R.blade[2]);
  px(c, 45, 40 + bob, 4, 2, R.wood[1]);
  shadedEllipse(c, 44, 41 + bob, 3, 4, R.goblin, 1);
}

function skeleton(c: Ctx, i: number): void {
  const { legA, legB, bob } = walkPose(i);
  // 足の骨
  line(c, 29, 47, 28 + legA, 54, 2.6, R.bone[1]);
  line(c, 28 + legA, 54, 28 + legA, 60, 2.4, R.bone[1]);
  line(c, 35, 47, 36 + legB, 54, 2.6, R.bone[2]);
  line(c, 36 + legB, 54, 36 + legB, 60, 2.4, R.bone[2]);
  ellipse(c, 27 + legA, 61, 3.5, 1.5, R.bone[1]);
  ellipse(c, 37 + legB, 61, 3.5, 1.5, R.bone[2]);
  // 骨盤と背骨
  shadedEllipse(c, 32, 46, 7, 3, R.bone, 1);
  line(c, 32, 33 + bob, 32, 46, 2.4, R.bone[1]);
  // 奥の腕
  line(c, 25, 33 + bob, 22, 41 + bob, 2.2, R.bone[0]);
  line(c, 22, 41 + bob, 24, 48 + bob, 2, R.bone[0]);
  // あばら
  shadedEllipse(c, 32, 37 + bob, 9, 6.5, R.bone, 2);
  for (const y of [35, 38, 41]) px(c, 25, y + bob, 15, 1, R.bone[0]);
  px(c, 31, 33 + bob, 2, 10, R.bone[2]);
  // 頭蓋骨
  shadedEllipse(c, 33, 21 + bob, 10, 9.5, R.bone, 2);
  shadedPoly(c, [[27, 26 + bob], [40, 26 + bob], [39, 32 + bob], [28, 32 + bob]], R.bone, 1);
  ellipse(c, 30, 21 + bob, 2.8, 3.2, DARK);
  ellipse(c, 37.5, 21 + bob, 2.8, 3.2, DARK);
  px(c, 30, 21 + bob, 1, 1, "#ff4a3a");
  px(c, 37, 21 + bob, 2, 1, "#ff4a3a");
  poly(c, [[33.5, 24 + bob], [35, 27 + bob], [32, 27 + bob]], DARK);
  for (const x of [29, 32, 35, 38]) px(c, x, 29 + bob, 1, 3, R.bone[0]);
  // 前の腕と剣
  line(c, 40, 33 + bob, 44, 40 + bob, 2.2, R.bone[2]);
  line(c, 44, 40 + bob, 47, 45 + bob, 2, R.bone[2]);
  poly(c, [[46, 43 + bob], [53, 12 + bob], [55, 13 + bob], [49, 44 + bob]], R.blade[1]);
  line(c, 53.5, 14 + bob, 48, 42 + bob, 0.8, R.blade[3]);
  px(c, 43, 42 + bob, 9, 2, R.gold[1]);
}

function knight(c: Ctx, i: number): void {
  const { legA, legB, bob } = walkPose(i);
  // 足
  shadedPoly(c, [[25, 49], [31, 49], [30 + legA, 58], [24 + legA, 58]], R.steel, 1);
  shadedPoly(c, [[33, 49], [39, 49], [40 + legB, 58], [34 + legB, 58]], R.steel, 1);
  shadedEllipse(c, 27 + legA, 60, 5, 2.6, R.steel, 1);
  shadedEllipse(c, 37 + legB, 60, 5, 2.6, R.steel, 1);
  // 奥の腕の盾
  shadedPoly(c, [[11, 33 + bob], [23, 33 + bob], [23, 46 + bob], [17, 52 + bob], [11, 46 + bob]], R.plume, 2);
  px(c, 16, 36 + bob, 2, 12, R.gold[2]);
  px(c, 12, 40 + bob, 10, 2, R.gold[2]);
  // 胴の鎧と腰の板
  shadedPoly(c, [[23, 31 + bob], [41, 31 + bob], [42, 47 + bob], [22, 47 + bob]], R.steel, 3);
  shadedPoly(c, [[22, 46 + bob], [42, 46 + bob], [43, 51], [21, 51]], R.steel, 1);
  px(c, 22, 45 + bob, 20, 2, R.tunic[0]);
  px(c, 31, 45 + bob, 2, 2, R.gold[2]);
  // 肩当て
  shadedEllipse(c, 23, 32 + bob, 6, 4.5, R.steel, 2);
  // 兜と羽根飾り
  shadedPoly(c, [[30, 11 + bob], [26, 3 + bob], [17, 2 + bob], [10, 8 + bob], [16, 6 + bob], [24, 8 + bob], [27, 13 + bob]], R.plume, 1);
  shadedEllipse(c, 32, 21 + bob, 10.5, 11, R.steel, 3);
  px(c, 26, 19 + bob, 16, 5, DARK); // 面頬のすき間
  px(c, 35, 21 + bob, 5, 1, "#ff5a40");
  px(c, 36, 20 + bob, 3, 1, "#ff9a70");
  px(c, 31, 11 + bob, 2, 8, R.steel[2]); // 兜の稜線
  for (const x of [36, 39]) px(c, x, 26 + bob, 1, 2, DARK);
  // 前の肩当てと腕と剣
  poly(c, [[46, 47 + bob], [51, 8 + bob], [54, 9 + bob], [49, 48 + bob]], R.blade[1]);
  line(c, 52, 11 + bob, 47.5, 45 + bob, 0.8, R.blade[3]);
  px(c, 42, 45 + bob, 12, 2, R.gold[1]);
  shadedEllipse(c, 44, 44 + bob, 3.5, 3.5, R.steel, 1);
  shadedEllipse(c, 42, 32 + bob, 6, 4.5, R.steel, 2);
}

// 1コマ分の絵を描く（ドット絵への変換前）
export function drawFrame(c: Ctx, name: SpriteName, anim: AnimName, i: number): void {
  switch (name) {
    case "mage": return mage(c, anim, i);
    case "slime": return slime(c, i);
    case "bat": return bat(c, i);
    case "goblin": return goblin(c, i);
    case "skeleton": return skeleton(c, i);
    case "knight": return knight(c, i);
  }
}

// 1コマ分のドット絵をキャンバスに作る
export function renderFrame(name: SpriteName, anim: AnimName, i: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE_SIZE;
  const c = canvas.getContext("2d")!;
  beginPaint();
  drawFrame(c, name, anim, i);
  const img = c.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  finalizePixels(img.data, SPRITE_SIZE, SPRITE_SIZE, usedColors());
  c.putImageData(img, 0, 0);
  return canvas;
}

export function frameKey(name: SpriteName, anim: AnimName, frame: number): string {
  return `sprite:${name}:${anim}:${frame}`;
}

export function frameList(): { name: SpriteName; anim: AnimName; frame: number }[] {
  const list: { name: SpriteName; anim: AnimName; frame: number }[] = [];
  for (const name of [PLAYER_SPRITE, ...ENEMY_SPRITES] as SpriteName[]) {
    for (let f = 0; f < WALK_FRAMES; f++) list.push({ name, anim: "walk", frame: f });
  }
  for (let f = 0; f < IDLE_FRAMES; f++) list.push({ name: PLAYER_SPRITE, anim: "idle", frame: f });
  return list;
}

export function makeSprites(scene: Phaser.Scene): void {
  for (const { name, anim, frame } of frameList()) {
    const key = frameKey(name, anim, frame);
    if (scene.textures.exists(key)) continue;
    const tex = scene.textures.addCanvas(key, renderFrame(name, anim, frame))!;
    // 拡大縮小してもぼやけないように（ドット絵のくっきりさを保つ）
    tex.setFilter(1 as Phaser.Textures.FilterMode); // 1 = NEAREST（テストで Phaser 本体を読み込まないよう数値で指定）
  }
}
