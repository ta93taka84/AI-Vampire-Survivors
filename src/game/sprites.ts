// 主人公と敵の絵（重厚なファンタジー調）。128×128 のキャンバスに図形とグラデーションで描き、半分の大きさで表示する。
// 光は左上から。絵はすべて右向きで、左を向くときは左右反転して使う。
// 歩き（羽ばたき・うごめき）は4コマ。主人公だけ、立ち止まったときの呼吸2コマもある。
import type Phaser from "phaser";
import {
  type Ctx, flat, glow, grain, type Material, pathEllipse, pathPoly, pathSmooth, stroke, volume,
} from "./paint";

export const SPRITE_SIZE = 128;
export const SPRITE_SCALE = 0.5; // 画面上では 64×64 の大きさで表示する
export const FOOT_MARGIN = 6; // 絵の下端から足元までの余白（キャンバスの座標）

export const PLAYER_SPRITE = "mage";
// 出現時刻（分）ごとの敵の種類。添字 = 分（4分以降は最後のまま）
export const ENEMY_SPRITES = ["slime", "bat", "goblin", "skeleton", "knight"] as const;
export type SpriteName = typeof PLAYER_SPRITE | (typeof ENEMY_SPRITES)[number];
export type AnimName = "walk" | "idle";

export const WALK_FRAMES = 4;
export const IDLE_FRAMES = 2;
// 1秒あたりのコマ数。羽ばたきは歩きより速く
export const ANIM_FPS: Record<SpriteName, number> = { mage: 8, slime: 5, bat: 12, goblin: 9, skeleton: 8, knight: 7 };
export const IDLE_FPS = 2;

// 素材の色（明るい面・中間・影・縁の光）。彩度を抑えた暗めの色で、光る部分だけ鮮やかにする
const M = {
  robe: { light: "#46588e", mid: "#242f56", dark: "#0b1020", rim: "#9db8ff" },
  beard: { light: "#e4e2dc", mid: "#9a988f", dark: "#3c3a36" },
  lining: { light: "#8a2a36", mid: "#4e121b", dark: "#1e0509" },
  gold: { light: "#f0d07a", mid: "#a8812e", dark: "#4a3210", rim: "#fff2c0" },
  skin: { light: "#efc3a0", mid: "#b37b5a", dark: "#4e2e20" },
  wood: { light: "#80593a", mid: "#4a321e", dark: "#1e130a" },
  leather: { light: "#7a5c3e", mid: "#3e2c1e", dark: "#150e08" },
  ooze: { light: "#76b860", mid: "#2a5e2c", dark: "#06160a", rim: "#b8f0a0" },
  wing: { light: "#6a4c72", mid: "#33223d", dark: "#0e0814", rim: "#b28ad0" },
  fur: { light: "#7a5c84", mid: "#3e2a4a", dark: "#140c1a", rim: "#c8a0e0" },
  goblin: { light: "#9cb064", mid: "#5a7230", dark: "#1c2a0a", rim: "#d8f0a0" },
  bone: { light: "#f0e6cc", mid: "#ada184", dark: "#3e3628", rim: "#fffbe8" },
  cloth: { light: "#5a5048", mid: "#302a26", dark: "#0e0c0a" },
  steel: { light: "#9aa2ba", mid: "#3e4456", dark: "#0e1016", rim: "#d0dcff" },
  cape: { light: "#a83444", mid: "#5c1520", dark: "#200509" },
  blade: { light: "#e6e8ee", mid: "#8a8e98", dark: "#2a2c34", rim: "#ffffff" },
  rust: { light: "#b08a6a", mid: "#6a4a34", dark: "#2a1a10" },
} satisfies Record<string, Material>;

// 歩きのコマごとの足の出し方・上下の揺れ・裾の揺れ
function walkPose(i: number): { step: number; bob: number } {
  return { step: [1, 0, -1, 0][i % 4], bob: [0, -2, 0, -2][i % 4] };
}

// 旅の魔法使い：深い青のローブと赤い裏地のマント、フードの影の顔、光る結晶の杖
function mage(c: Ctx, anim: AnimName, i: number): void {
  const walk = anim === "walk";
  const { step, bob: wb } = walk ? walkPose(i) : { step: 0, bob: 0 };
  const bob = walk ? wb : (i % 2) * 1.5;
  const sway = step * 4;
  // マント（体の後ろでなびく）
  volume(c, pathSmooth([[52, 46 + bob], [40, 70], [30 - sway, 112], [44, 118], [60, 112], [62, 60 + bob]]), M.lining);
  volume(c, pathSmooth([[50, 44 + bob], [36, 72], [26 - sway, 110], [34, 116], [46, 104], [56, 60 + bob]]), M.robe);
  // 足（裾からのぞく長靴）
  volume(c, pathEllipse(56 + step * 7, 119, 8, 4), M.leather, { shade: 2 });
  volume(c, pathEllipse(74 - step * 7, 119, 8, 4), M.leather, { shade: 2 });
  // ローブ
  volume(c, pathSmooth([[52, 46 + bob], [76, 46 + bob], [84, 80], [90 + sway * 0.5, 116], [64, 120], [40 + sway * 0.5, 116], [46, 80]]), M.robe, { shade: 7 });
  // 前の合わせの金の縁取りと帯
  stroke(c, [[66, 52 + bob], [68, 80 + bob], [70 + sway * 0.3, 116]], 2.4, M.gold.mid);
  stroke(c, [[42 + sway * 0.5, 115], [64, 119], [89 + sway * 0.5, 115]], 3, M.gold.mid);
  volume(c, pathPoly([[47, 74 + bob], [81, 74 + bob], [82, 80 + bob], [46, 80 + bob]]), M.leather, { shade: 2 });
  volume(c, pathEllipse(66, 77 + bob, 4, 4), M.gold, { shade: 1.5 });
  // 杖
  stroke(c, [[96, 22 + bob], [92, 122]], 4.5, M.wood.dark);
  stroke(c, [[95, 22 + bob], [91, 120]], 2, M.wood.light);
  // 杖の先の結晶と光
  glow(c, 97, 15 + bob, 18, "#5fd0ff", "#e8fbff");
  volume(c, pathPoly([[97, 3 + bob], [103, 14 + bob], [97, 26 + bob], [91, 14 + bob]]), { light: "#c8f4ff", mid: "#3fa8e0", dark: "#0c3c66", rim: "#ffffff" }, { shade: 3 });
  // 前の腕（袖）と手
  volume(c, pathSmooth([[72, 50 + bob], [86, 56 + bob], [94, 74 + bob], [86, 78 + bob], [76, 66 + bob]]), M.robe, { shade: 4 });
  volume(c, pathEllipse(93, 72 + bob, 5, 5), M.skin, { shade: 2 });
  // フード（後ろにたれる先）と顔
  volume(c, pathSmooth([[50, 30 + bob], [40, 40 + bob], [34, 56 + bob], [48, 50 + bob]]), M.robe, { shade: 3 });
  volume(c, pathSmooth([[48, 22 + bob], [62, 14 + bob], [78, 20 + bob], [82, 36 + bob], [78, 52 + bob], [60, 54 + bob], [48, 44 + bob]]), M.robe, { shade: 6 });
  // フードの中の深い影。顔は鼻先と頬だけが光を受け、灰色のひげが胸元まで垂れる
  flat(c, pathSmooth([[60, 26 + bob], [76, 22 + bob], [82, 36 + bob], [78, 50 + bob], [64, 50 + bob], [60, 38 + bob]]), "#05060b");
  volume(c, pathSmooth([[70, 38 + bob], [78, 37 + bob], [80, 43 + bob], [74, 46 + bob]]), M.skin, { shade: 2, outline: false });
  volume(c, pathSmooth([[64, 44 + bob], [80, 43 + bob], [80, 54 + bob], [74, 70 + bob], [70, 62 + bob], [64, 54 + bob]]), M.beard, { shade: 3 });
  stroke(c, [[72, 48 + bob], [73, 62 + bob]], 1, "rgba(60,60,70,0.6)");
  // 影の中で光る目
  glow(c, 70, 34 + bob, 3.5, "#8fe6ff");
  glow(c, 77, 33 + bob, 3.5, "#8fe6ff");
}

// スライム（濁った緑の粘体。中の光と泡）
function slime(c: Ctx, i: number): void {
  const [sx, sy] = [[1, 1], [1.12, 0.86], [1, 1], [0.9, 1.12]][i % 4];
  const rx = 38 * sx, ry = 32 * sy;
  const cy = 120 - ry;
  volume(c, pathSmooth([
    [64 - rx, 120], [64 - rx * 1.02, cy + ry * 0.2], [64 - rx * 0.7, cy - ry * 0.7], [64, cy - ry],
    [64 + rx * 0.7, cy - ry * 0.7], [64 + rx * 1.02, cy + ry * 0.2], [64 + rx, 120],
  ]), M.ooze, { shade: 9, rim: 3 });
  // 中の光る核
  glow(c, 58, cy + ry * 0.35, ry * 0.6, "#5ad048", "#b8f0a0");
  // 泡
  for (const [bx, by, br] of [[44, 0.5, 3], [80, 0.7, 2.5], [66, 0.85, 2]] as const) {
    c.beginPath();
    c.arc(bx * (0.6 + 0.4 * sx), cy + ry * by, br, 0, Math.PI * 2);
    c.strokeStyle = "rgba(220,255,200,0.6)";
    c.lineWidth = 1;
    c.stroke();
  }
  // てかり
  flat(c, pathEllipse(48, cy - ry * 0.45, rx * 0.2, ry * 0.1, -0.4), "rgba(230,255,220,0.45)");
  // 目（濁った黄色の光）
  glow(c, 72, cy - ry * 0.1, 5, "#f0e060", "#fffbd0");
  glow(c, 86, cy - ry * 0.05, 5, "#f0e060", "#fffbd0");
}

// 大コウモリ（皮膜の翼、赤く光る目）
function bat(c: Ctx, i: number): void {
  const h = [26, 6, -18, 6][i % 4]; // 翼の先の高さ
  const by = [0, 4, 8, 4][i % 4];
  const wing = (dir: 1 | -1) => {
    const x = (v: number) => 64 + dir * v;
    volume(c, pathPoly([
      [x(8), 56 + by], [x(26), 42 + by - h * 0.5], [x(56), 34 + by - h], [x(58), 60 + by - h * 0.4],
      [x(48), 56 + by - h * 0.2], [x(40), 70 + by - h * 0.1], [x(30), 62 + by], [x(20), 72 + by], [x(10), 66 + by],
    ]), M.wing, { shade: 5 });
    // 翼の骨
    stroke(c, [[x(8), 56 + by], [x(56), 34 + by - h]], 2, "#1a1020");
    stroke(c, [[x(26), 42 + by - h * 0.5], [x(40), 70 + by - h * 0.1]], 1.5, "#1a1020");
    stroke(c, [[x(26), 42 + by - h * 0.5], [x(20), 72 + by]], 1.5, "#1a1020");
  };
  wing(-1);
  wing(1);
  // 耳と体
  volume(c, pathPoly([[52, 46 + by], [48, 24 + by], [60, 40 + by]]), M.fur, { shade: 2 });
  volume(c, pathPoly([[76, 46 + by], [80, 24 + by], [68, 40 + by]]), M.fur, { shade: 2 });
  volume(c, pathSmooth([[50, 46 + by], [64, 36 + by], [78, 46 + by], [80, 66 + by], [64, 80 + by], [48, 66 + by]]), M.fur, { shade: 6 });
  glow(c, 57, 54 + by, 5, "#ff3a2a", "#ffd0c0");
  glow(c, 71, 54 + by, 5, "#ff3a2a", "#ffd0c0");
  stroke(c, [[59, 66 + by], [60, 71 + by]], 2, "#f0e8e0");
  stroke(c, [[69, 66 + by], [68, 71 + by]], 2, "#f0e8e0");
}

// ゴブリン（猫背、長い耳、革の胸当て、錆びた刃）
function goblin(c: Ctx, i: number): void {
  const { step, bob } = walkPose(i);
  // 足
  volume(c, pathSmooth([[54, 92], [62, 92], [60 + step * 6, 118], [52 + step * 6, 118]]), M.goblin, { shade: 3 });
  volume(c, pathSmooth([[66, 92], [74, 92], [78 - step * 6, 118], [70 - step * 6, 118]]), M.goblin, { shade: 3 });
  volume(c, pathEllipse(55 + step * 6, 119, 7, 3.5), M.leather, { shade: 2 });
  volume(c, pathEllipse(75 - step * 6, 119, 7, 3.5), M.leather, { shade: 2 });
  // 奥の腕
  volume(c, pathSmooth([[48, 62 + bob], [40, 78 + bob], [44, 90 + bob], [50, 80 + bob]]), M.goblin, { shade: 3 });
  // 胴（猫背の背中と、革の胸当て・腰布）
  volume(c, pathSmooth([[46, 58 + bob], [62, 52 + bob], [80, 60 + bob], [82, 84 + bob], [64, 96], [46, 88]]), M.goblin, { shade: 6 });
  volume(c, pathSmooth([[50, 64 + bob], [78, 64 + bob], [80, 84 + bob], [50, 86 + bob]]), M.leather, { shade: 4 });
  volume(c, pathPoly([[48, 86 + bob], [82, 84 + bob], [78, 100], [70, 96], [64, 102], [56, 96], [50, 100]]), M.cloth, { shade: 3 });
  // 奥の耳・頭・手前の耳
  volume(c, pathPoly([[52, 40 + bob], [20, 26 + bob], [34, 44 + bob], [52, 50 + bob]]), M.goblin, { shade: 3 });
  volume(c, pathSmooth([[52, 34 + bob], [66, 28 + bob], [82, 34 + bob], [88, 46 + bob], [82, 58 + bob], [64, 60 + bob], [54, 52 + bob]]), M.goblin, { shade: 6 });
  volume(c, pathPoly([[78, 36 + bob], [110, 22 + bob], [96, 42 + bob], [80, 48 + bob]]), M.goblin, { shade: 3 });
  // 鼻・目・口
  volume(c, pathSmooth([[84, 44 + bob], [94, 48 + bob], [86, 52 + bob]]), M.goblin, { shade: 2 });
  glow(c, 72, 42 + bob, 5, "#ffd23a", "#fff6c0");
  glow(c, 82, 42 + bob, 4, "#ffd23a", "#fff6c0");
  stroke(c, [[70, 54 + bob], [84, 54 + bob]], 1.6, "#140c06");
  stroke(c, [[76, 54 + bob], [77, 58 + bob]], 1.6, "#e8e0c0");
  // 前の腕と錆びた刃
  volume(c, pathPoly([[92, 74 + bob], [112, 46 + bob], [116, 48 + bob], [98, 78 + bob]]), M.rust, { shade: 2 });
  stroke(c, [[86, 80 + bob], [96, 74 + bob]], 3.5, M.leather.dark);
  volume(c, pathSmooth([[76, 62 + bob], [88, 68 + bob], [92, 80 + bob], [84, 82 + bob]]), M.goblin, { shade: 3 });
}

// スケルトン（黒ずんだ骨、ぼろ布、錆びた剣、眼窩の赤い光）
function skeleton(c: Ctx, i: number): void {
  const { step, bob } = walkPose(i);
  // 足の骨
  stroke(c, [[58, 88], [56 + step * 6, 104], [56 + step * 6, 118]], 4.5, M.bone.dark);
  stroke(c, [[58, 88], [56 + step * 6, 104], [56 + step * 6, 118]], 3, M.bone.mid);
  stroke(c, [[70, 88], [72 - step * 6, 104], [72 - step * 6, 118]], 4.5, M.bone.dark);
  stroke(c, [[70, 88], [72 - step * 6, 104], [72 - step * 6, 118]], 3, M.bone.light);
  // 奥の腕
  stroke(c, [[50, 58 + bob], [44, 74 + bob], [48, 88 + bob]], 3, M.bone.mid);
  // ぼろ布の腰巻き
  volume(c, pathPoly([[48, 82 + bob], [80, 82 + bob], [78, 100], [72, 96], [66, 104], [60, 96], [52, 102]]), M.cloth, { shade: 3 });
  // あばらと背骨
  volume(c, pathSmooth([[50, 56 + bob], [78, 56 + bob], [80, 70 + bob], [64, 82 + bob], [48, 70 + bob]]), M.bone, { shade: 4 });
  for (const y of [62, 68, 74]) stroke(c, [[52, y + bob], [76, y + bob]], 1.6, "#2a241a");
  stroke(c, [[64, 56 + bob], [64, 84 + bob]], 3, M.bone.light);
  // 頭蓋骨
  volume(c, pathSmooth([[50, 30 + bob], [64, 20 + bob], [80, 28 + bob], [84, 42 + bob], [78, 52 + bob], [54, 52 + bob], [48, 42 + bob]]), M.bone, { shade: 5 });
  volume(c, pathPoly([[58, 48 + bob], [80, 48 + bob], [78, 58 + bob], [60, 58 + bob]]), M.bone, { shade: 2 });
  flat(c, pathEllipse(62, 38 + bob, 5, 6), "#0a0806");
  flat(c, pathEllipse(76, 38 + bob, 5, 6), "#0a0806");
  glow(c, 62, 39 + bob, 4, "#ff3a2a", "#ffc0a0");
  glow(c, 76, 39 + bob, 4, "#ff3a2a", "#ffc0a0");
  flat(c, pathPoly([[69, 44 + bob], [72, 49 + bob], [66, 49 + bob]]), "#0a0806");
  for (const x of [62, 66, 70, 74]) stroke(c, [[x, 51 + bob], [x, 57 + bob]], 1.2, "#2a241a");
  // 前の腕と錆びた剣
  volume(c, pathPoly([[86, 86 + bob], [100, 30 + bob], [105, 31 + bob], [92, 88 + bob]]), M.blade, { shade: 2 });
  flat(c, pathPoly([[96, 58 + bob], [100, 44 + bob], [102, 46 + bob], [98, 60 + bob]]), "rgba(120,70,40,0.6)");
  stroke(c, [[80, 84 + bob], [100, 88 + bob]], 3.5, M.gold.mid);
  stroke(c, [[76, 58 + bob], [84, 74 + bob], [90, 84 + bob]], 3, M.bone.light);
}

// 黒い騎士（黒鋼の鎧、ぼろの赤いマント、面頬の奥の光）
function knight(c: Ctx, i: number): void {
  const { step, bob } = walkPose(i);
  const sway = step * 4;
  // マント
  volume(c, pathSmooth([[50, 48 + bob], [36, 76], [28 - sway, 116], [40, 112], [48, 120], [58, 110], [64, 56 + bob]]), M.cape, { shade: 5 });
  // 足
  volume(c, pathSmooth([[52, 90], [62, 90], [60 + step * 6, 116], [50 + step * 6, 116]]), M.steel, { shade: 3 });
  volume(c, pathSmooth([[66, 90], [76, 90], [80 - step * 6, 116], [70 - step * 6, 116]]), M.steel, { shade: 3 });
  volume(c, pathEllipse(54 + step * 6, 118, 9, 4), M.steel, { shade: 2 });
  volume(c, pathEllipse(76 - step * 6, 118, 9, 4), M.steel, { shade: 2 });
  // 胴鎧と腰の板
  volume(c, pathSmooth([[48, 54 + bob], [80, 54 + bob], [84, 78 + bob], [78, 94], [50, 94], [44, 78 + bob]]), M.steel, { shade: 7 });
  stroke(c, [[64, 58 + bob], [64, 90]], 1.5, "rgba(200,215,255,0.35)");
  volume(c, pathPoly([[46, 84 + bob], [82, 84 + bob], [84, 98], [44, 98]]), M.steel, { shade: 3 });
  // 肩当て（奥）
  volume(c, pathEllipse(48, 56 + bob, 11, 8, -0.3), M.steel, { shade: 4 });
  // 兜（とがった面頬）
  volume(c, pathSmooth([[50, 30 + bob], [62, 16 + bob], [76, 20 + bob], [84, 34 + bob], [82, 48 + bob], [66, 54 + bob], [52, 48 + bob]]), M.steel, { shade: 6 });
  flat(c, pathPoly([[60, 34 + bob], [84, 32 + bob], [84, 38 + bob], [60, 40 + bob]]), "#050508");
  glow(c, 72, 36 + bob, 7, "#ff4a28", "#ffe0c0");
  glow(c, 80, 35 + bob, 5, "#ff4a28", "#ffe0c0");
  stroke(c, [[62, 18 + bob], [64, 30 + bob]], 2, "rgba(210,220,255,0.5)");
  // 前の肩当てと大剣
  volume(c, pathPoly([[88, 96 + bob], [98, 20 + bob], [104, 21 + bob], [96, 98 + bob]]), M.blade, { shade: 2 });
  stroke(c, [[82, 92 + bob], [104, 96 + bob]], 4, M.gold.mid);
  volume(c, pathEllipse(90, 92 + bob, 6, 6), M.steel, { shade: 2 });
  volume(c, pathEllipse(78, 58 + bob, 12, 9, 0.3), M.steel, { shade: 4 });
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

export function renderFrame(name: SpriteName, anim: AnimName, i: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE_SIZE;
  const c = canvas.getContext("2d")!;
  drawFrame(c, name, anim, i);
  grain(c, name.length * 97 + i * 13 + (anim === "idle" ? 7 : 0));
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
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, renderFrame(name, anim, frame));
  }
}
