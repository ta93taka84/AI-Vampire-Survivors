// 主人公と敵のドット絵（32×32、2頭身、太い黒の主線）。部品ごとに図形で描いてドット絵に変換し、主線を付けて重ねる（pixelArt.ts）。
// 絵はすべて右向き。左を向くときは左右反転して使う。
// 歩き（羽ばたき・伸び縮み）は4コマ。主人公だけ、立ち止まったときの呼吸2コマもある。
import type Phaser from "phaser";
import { type Ctx, detail, ellipse, line, part, poly, px, type Ramp, shadedEllipse, shadedPoly } from "./pixelArt";

export const SPRITE_SIZE = 32; // マス目。絵は 64×64 の座標で描き、32×32 に縮めてドット絵にする
export const SPRITE_SCALE = 2; // 画面上では 64×64 の大きさで表示する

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

const DARK = "#141018";
const WHITE = "#ffffff";

// 歩きのコマごとの足の出し方と上下の揺れ
function walkPose(i: number): { legA: number; legB: number; bob: number } {
  const legA = [2, 0, -2, 0][i % 4];
  return { legA, legB: -legA, bob: [0, -2, 0, -2][i % 4] }; // 32マスに縮めたとき1マスになるよう2の倍数
}

// 2頭身の大きな目（黒目に白いハイライト）
function eyes(c: Ctx, x1: number, x2: number, y: number, h = 5, w = 3, color = DARK): void {
  for (const x of [x1, x2]) {
    px(c, x, y, w, h, color);
    px(c, x, y, Math.max(1, w - 2), 2, WHITE);
  }
}

function mage(c: Ctx, anim: AnimName, i: number): void {
  const walk = anim === "walk";
  const { legA, legB, bob: wbob } = walk ? walkPose(i) : { legA: 0, legB: 0, bob: 0 };
  const bob = walk ? wbob : (i % 2) * 2; // 立ち止まり中は息をするように上下
  // 足
  part(c, (p) => shadedEllipse(p, 27 + legA, 57, 4, 3, R.boot, 1));
  part(c, (p) => shadedEllipse(p, 37 + legB, 57, 4, 3, R.boot, 1));
  // 杖（体の前）
  part(c, (p) => {
    line(p, 49, 22 + bob, 49, 58, 3, R.wood[1]);
    shadedPoly(p, [[49, 9 + bob], [54, 16 + bob], [49, 23 + bob], [44, 16 + bob]], R.crystal, 2);
  });
  // ローブ（裾と帯の金の縁取りも同じ部品の中に描く）
  part(c, (p) => {
    shadedPoly(p, [[24, 38 + bob], [40, 38 + bob], [44, 56], [20, 56]], R.robe, 3);
    shadedPoly(p, [[21, 52], [43, 52], [44, 56], [20, 56]], R.robeTrim, 1);
    shadedPoly(p, [[23, 44 + bob], [41, 44 + bob], [41.5, 46 + bob], [22.5, 46 + bob]], R.robeTrim, 1);
  });
  // 手
  part(c, (p) => shadedEllipse(p, 46, 45 + bob, 3, 3, R.skin, 1));
  // 頭（フード。後ろにとがった先）
  part(c, (p) => {
    shadedPoly(p, [[20, 18 + bob], [7, 9 + bob], [22, 11 + bob]], R.robe, 2);
    shadedEllipse(p, 32, 25 + bob, 16, 15, R.robe, 3);
  });
  // 顔
  part(c, (p) => shadedEllipse(p, 35, 29 + bob, 10, 8, R.skin, 2));
  detail(c, (p) => {
    eyes(p, 30, 36, 26 + bob, 6, 3);
    px(p, 28, 32 + bob, 2, 2, "#f0a0a0");
    px(p, 40, 32 + bob, 2, 2, "#f0a0a0");
  });
}

function slime(c: Ctx, i: number): void {
  // 伸び縮み：横に広がると低く、縦に伸びると細く
  const [sx, sy] = [[1, 1], [1.12, 0.86], [1, 1], [0.9, 1.12]][i % 4];
  const rx = 20 * sx, ry = 18 * sy;
  const cy = 58 - ry;
  part(c, (p) => {
    p.save();
    p.beginPath();
    p.rect(0, 0, 64, 58.5); // 底は平ら
    p.clip();
    shadedEllipse(p, 32, cy + 2, rx, ry + 2, R.slime, 3);
    p.restore();
  });
  detail(c, (p) => {
    ellipse(p, 24, cy - ry * 0.4, rx * 0.2, ry * 0.15, R.slime[3]);
    px(p, 21, cy + ry * 0.5, 2, 2, R.slime[2]);
    px(p, 40, cy + ry * 0.65, 2, 2, R.slime[2]);
    const ey = Math.round((cy - 2) / 2) * 2; // 目の位置はマス目にそろえる
    eyes(p, 32, 41, ey - 1, 8, 4);
    px(p, 37, ey + 8, 3, 1, DARK);
  });
}

function bat(c: Ctx, i: number): void {
  const h = [12, 3, -8, 3][i % 4]; // 羽の先の高さ
  const by = [0, 2, 4, 2][i % 4]; // 羽ばたきに合わせて体も上下
  const wing = (dir: 1 | -1) => part(c, (p) => {
    const x = (v: number) => 32 + dir * v;
    shadedPoly(p, [
      [x(8), 30 + by], [x(16), 22 + by - h * 0.5], [x(29), 18 + by - h], [x(29), 32 + by - h * 0.4],
      [x(24), 30 + by - h * 0.2], [x(20), 37 + by - h * 0.1], [x(15), 33 + by], [x(10), 38 + by],
    ], R.batWing, 2);
  });
  wing(-1);
  wing(1);
  // 体（耳も同じ部品）
  part(c, (p) => {
    shadedPoly(p, [[24, 24 + by], [22, 12 + by], [30, 20 + by]], R.batBody, 1);
    shadedPoly(p, [[40, 24 + by], [42, 12 + by], [34, 20 + by]], R.batBody, 1);
    shadedEllipse(p, 32, 31 + by, 12, 11, R.batBody, 3);
  });
  detail(c, (p) => {
    for (const x of [26, 35]) {
      px(p, x, 27 + by, 3, 4, DARK);
      px(p, x + 1, 28 + by, 1, 2, "#ff4a3a");
    }
    px(p, 29, 36 + by, 1, 2, WHITE);
    px(p, 34, 36 + by, 1, 2, WHITE);
  });
}

function goblin(c: Ctx, i: number): void {
  const { legA, legB, bob } = walkPose(i);
  part(c, (p) => shadedEllipse(p, 27 + legA, 57, 4, 3, R.boot, 1));
  part(c, (p) => shadedEllipse(p, 37 + legB, 57, 4, 3, R.boot, 1));
  // 体（ぼろの上着）
  part(c, (p) => {
    shadedPoly(p, [[24, 40 + bob], [40, 40 + bob], [42, 54], [37, 52], [32, 55], [27, 52], [22, 54]], R.tunic, 2);
    px(p, 23, 47 + bob, 18, 2, R.boot[1]);
  });
  // 奥の耳・頭・手前の耳
  part(c, (p) => shadedPoly(p, [[22, 24 + bob], [6, 16 + bob], [12, 26 + bob], [22, 30 + bob]], R.goblin, 1));
  part(c, (p) => shadedEllipse(p, 32, 27 + bob, 15, 13, R.goblin, 3));
  part(c, (p) => shadedPoly(p, [[42, 22 + bob], [58, 13 + bob], [53, 24 + bob], [43, 30 + bob]], R.goblin, 1));
  detail(c, (p) => {
    for (const x of [32, 39]) {
      px(p, x, 24 + bob, 4, 5, "#ffd84a");
      px(p, x + 2, 24 + bob, 1, 5, DARK);
    }
    px(p, 31, 22 + bob, 5, 1, R.goblin[0]);
    px(p, 38, 22 + bob, 5, 1, R.goblin[0]);
    px(p, 34, 33 + bob, 8, 1, DARK);
    px(p, 36, 34 + bob, 2, 2, "#f0e6c0");
  });
  // 短剣と手
  part(c, (p) => poly(p, [[46, 44 + bob], [55, 32 + bob], [57, 33.5 + bob], [48.5, 46 + bob]], R.blade[2]));
  part(c, (p) => shadedEllipse(p, 45, 46 + bob, 3, 3, R.goblin, 1));
}

function skeleton(c: Ctx, i: number): void {
  const { legA, legB, bob } = walkPose(i);
  // 足の骨
  part(c, (p) => {
    line(p, 29, 49, 28 + legA, 57, 3, R.bone[1]);
    line(p, 35, 49, 36 + legB, 57, 3, R.bone[2]);
  });
  // 剣（体の後ろ側の手で持つ）
  part(c, (p) => {
    poly(p, [[45, 46 + bob], [51, 20 + bob], [54, 21 + bob], [48, 47 + bob]], R.blade[1]);
    px(p, 42, 44 + bob, 10, 2, R.gold[1]);
  });
  // 胴（あばらと骨盤）
  part(c, (p) => {
    shadedEllipse(p, 32, 49, 6, 3, R.bone, 1);
    shadedEllipse(p, 32, 43 + bob, 8, 6, R.bone, 2);
    for (const y of [41, 44]) px(p, 25, y + bob, 14, 1, R.bone[0]);
    px(p, 31, 38 + bob, 2, 10, R.bone[2]);
  });
  part(c, (p) => line(p, 42, 40 + bob, 45, 45 + bob, 2.6, R.bone[2]));
  // 頭蓋骨（あごも同じ部品）
  part(c, (p) => {
    shadedEllipse(p, 32, 24 + bob, 15, 14, R.bone, 3);
    shadedPoly(p, [[24, 30 + bob], [40, 30 + bob], [39, 37 + bob], [25, 37 + bob]], R.bone, 1);
  });
  detail(c, (p) => {
    ellipse(p, 27.5, 25 + bob, 3.8, 4.4, DARK);
    ellipse(p, 37.5, 25 + bob, 3.8, 4.4, DARK);
    px(p, 27, 25 + bob, 2, 2, "#ff4a3a");
    px(p, 37, 25 + bob, 2, 2, "#ff4a3a");
    poly(p, [[32.5, 29 + bob], [34.5, 32 + bob], [30.5, 32 + bob]], DARK);
    for (const x of [27, 30, 33, 36]) px(p, x, 34 + bob, 1, 3, R.bone[0]);
  });
}

function knight(c: Ctx, i: number): void {
  const { legA, legB, bob } = walkPose(i);
  part(c, (p) => shadedEllipse(p, 27 + legA, 57, 4.5, 3, R.steel, 1));
  part(c, (p) => shadedEllipse(p, 37 + legB, 57, 4.5, 3, R.steel, 1));
  // 盾（奥の手）
  part(c, (p) => {
    shadedPoly(p, [[9, 38 + bob], [21, 38 + bob], [21, 50 + bob], [15, 55 + bob], [9, 50 + bob]], R.plume, 2);
    px(p, 14, 41 + bob, 2, 11, R.gold[2]);
    px(p, 10, 44 + bob, 10, 2, R.gold[2]);
  });
  // 胴の鎧
  part(c, (p) => {
    shadedPoly(p, [[23, 39 + bob], [41, 39 + bob], [42, 54], [22, 54]], R.steel, 3);
    px(p, 23, 48 + bob, 18, 2, R.tunic[0]);
    px(p, 31, 48 + bob, 2, 2, R.gold[2]);
  });
  // 羽根飾り → 兜
  part(c, (p) => shadedPoly(p, [[30, 12 + bob], [25, 4 + bob], [15, 3 + bob], [8, 10 + bob], [16, 8 + bob], [24, 11 + bob], [27, 15 + bob]], R.plume, 1));
  part(c, (p) => {
    shadedEllipse(p, 32, 25 + bob, 15, 14, R.steel, 3);
    px(p, 31, 11 + bob, 2, 10, R.steel[2]); // 兜の稜線
  });
  detail(c, (p) => {
    px(p, 22, 23 + bob, 22, 6, DARK); // 面頬のすき間
    px(p, 32, 25 + bob, 3, 2, "#ff5a40");
    px(p, 39, 25 + bob, 3, 2, "#ff5a40");
    for (const x of [33, 37, 41]) px(p, x, 32 + bob, 1, 3, DARK);
  });
  // 剣と手
  part(c, (p) => {
    poly(p, [[46, 50 + bob], [51, 16 + bob], [54, 17 + bob], [49, 51 + bob]], R.blade[1]);
    px(p, 42, 47 + bob, 12, 2, R.gold[1]);
  });
  part(c, (p) => shadedEllipse(p, 45, 48 + bob, 3, 3, R.steel, 1));
}

// 1コマ分の絵を描く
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
  // 部品ごとにドット絵化と主線付けをして重ねる（pixelArt.ts の part）
  drawFrame(canvas.getContext("2d")!, name, anim, i);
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
