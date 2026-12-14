// 主人公と敵の絵（黒い主線のない、描き込んだドット絵）。128×128 に下描きし、64×64 に縮めて限られた色に寄せる。
// 光は左上から。絵はすべて右向きで、左を向くときは左右反転して使う。
// 歩き（羽ばたき・うごめき）は4コマ。主人公だけ、立ち止まったときの呼吸2コマもある。
import type Phaser from "phaser";
import {
  type Ctx, flat, glow, makePalette, type Material, type Palette, pathEllipse, pathPoly, pathSmooth, pixelize, stroke, volume,
} from "./paint";

const DRAW_SIZE = 128; // 下描きの大きさ。半分に縮めてドット絵にする
export const SPRITE_SIZE = 64; // ドット絵のマス目
export const SPRITE_SCALE = 1;
export const FOOT_MARGIN = 3; // 絵の下端から足元までの余白（マス）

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
  crystal: { light: "#c8f4ff", mid: "#3fa8e0", dark: "#0c3c66", rim: "#ffffff" },
} satisfies Record<string, Material>;

// キャラごとの色の一覧（素材の段階の列＋光る色）
const PALETTES: Record<string, Palette> = {
  mage: makePalette([M.robe, M.lining, M.gold, M.skin, M.wood, M.beard, M.crystal], ["#8fe6ff"]),
  slime: makePalette([M.ooze], ["#f0e060", "#fffbd0"]),
  bat: makePalette([M.wing, M.fur], ["#ff3a2a", "#ffd0c0", "#f0e8e0"]),
  goblin: makePalette([M.goblin, M.leather, M.cloth, M.rust], ["#ffd23a", "#e8e0c0"]),
  skeleton: makePalette([M.bone, M.cloth, M.blade, M.gold], ["#ff3a2a", "#ffc0a0"]),
  knight: makePalette([M.steel, M.cape, M.blade, M.gold], ["#ff4a28", "#ffe0c0"]),
};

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

// スライム（不定形の粘体。地面に垂れ広がり、中に獲物の骨が沈んでいる）
function slime(c: Ctx, i: number): void {
  const w = [0, 3, 0, -3][i % 4]; // 横への伸び
  const h = [0, -4, 0, 4][i % 4]; // 上への伸び
  // 地面の溜まり
  volume(c, pathEllipse(64, 116, 42 + w, 7), M.ooze, { shade: 2, outline: false });
  // 本体：上が盛り上がったでこぼこの塊
  volume(c, pathSmooth([
    [24 - w, 118], [26 - w, 98], [34 - w, 80 - h * 0.5], [46, 70 - h], [56, 74 - h], [66, 62 - h], [80, 68 - h],
    [92 + w, 80 - h * 0.5], [100 + w, 98], [104 + w, 118],
  ]), M.ooze, { shade: 8, rim: 2.5 });
  // 中に沈んだ骨（暗い影として見える）
  flat(c, pathEllipse(54, 98, 8, 7), "rgba(12,30,14,0.55)");
  flat(c, pathPoly([[60, 104], [84, 96], [86, 99], [62, 107]]), "rgba(12,30,14,0.55)");
  // 垂れる雫
  for (const [x, len] of [[34, 10], [92, 8], [74, 6]] as const) {
    volume(c, pathSmooth([[x - 3, 100], [x + 3, 100], [x + 2, 104 + len + h * 0.3], [x - 2, 104 + len + h * 0.3]]), M.ooze, { shade: 1.5, outline: false });
  }
  // てかり
  stroke(c, [[42, 80 - h], [50, 74 - h], [58, 76 - h]], 2.5, "rgba(200,255,180,0.6)");
  // 小さな目がいくつも
  for (const [x, y, r] of [[70, 82, 3.5], [80, 86, 3], [62, 88, 2.5]] as const) glow(c, x, y - h * 0.6, r, "#f0e060", "#fffbd0");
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

// ゴブリン（やせて猫背。長い耳と鉤鼻、たすき掛けの革帯、腰布、錆びた短剣）
function goblin(c: Ctx, i: number): void {
  const { step, bob } = walkPose(i);
  // 奥の脚（膝を曲げた細い脚）
  volume(c, pathSmooth([[58, 84], [66, 86], [56 - step * 5, 102], [54 - step * 6, 117], [48 - step * 6, 117], [50 - step * 5, 100]]), M.goblin, { shade: 3 });
  // 奥の腕（長く垂れる）
  volume(c, pathSmooth([[54, 54 + bob], [60, 58 + bob], [50, 76 + bob], [48, 92 + bob], [42, 92 + bob], [44, 74 + bob]]), M.goblin, { shade: 3 });
  // 胴（前かがみ）
  volume(c, pathSmooth([[52, 52 + bob], [68, 46 + bob], [84, 54 + bob], [82, 72 + bob], [72, 86], [56, 86], [50, 70 + bob]]), M.goblin, { shade: 6 });
  // あばらと背骨の筋
  for (const y of [60, 66, 72]) stroke(c, [[64, y + bob], [76, y - 2 + bob]], 1.2, M.goblin.dark);
  // たすき掛けの革帯と腰布
  stroke(c, [[56, 52 + bob], [80, 78 + bob]], 4, M.leather.mid);
  stroke(c, [[56, 52 + bob], [80, 78 + bob]], 1.4, M.leather.light);
  volume(c, pathPoly([[54, 80], [80, 78], [82, 84], [78, 100], [72, 94], [66, 102], [60, 94], [54, 98], [52, 86]]), M.cloth, { shade: 3 });
  stroke(c, [[54, 82], [81, 80]], 3, M.leather.mid);
  // 手前の脚
  volume(c, pathSmooth([[66, 86], [76, 84], [80 + step * 5, 100], [82 + step * 6, 117], [74 + step * 6, 117], [72 + step * 5, 102]]), M.goblin, { shade: 3 });
  volume(c, pathEllipse(79 + step * 6, 118, 7, 3), M.leather, { shade: 1.5 });
  volume(c, pathEllipse(52 - step * 6, 118, 6, 3), M.leather, { shade: 1.5 });
  // 奥の耳・頭・手前の耳（頭は小さめで前に突き出す）
  volume(c, pathPoly([[66, 34 + bob], [42, 22 + bob], [52, 34 + bob], [64, 42 + bob]]), M.goblin, { shade: 2 });
  volume(c, pathSmooth([[66, 30 + bob], [78, 26 + bob], [90, 32 + bob], [92, 42 + bob], [86, 50 + bob], [72, 50 + bob], [66, 42 + bob]]), M.goblin, { shade: 5 });
  volume(c, pathPoly([[82, 30 + bob], [108, 16 + bob], [98, 32 + bob], [86, 38 + bob]]), M.goblin, { shade: 2 });
  // 鉤鼻・眉の影・目・牙
  volume(c, pathSmooth([[90, 36 + bob], [100, 42 + bob], [92, 46 + bob]]), M.goblin, { shade: 2 });
  stroke(c, [[76, 34 + bob], [88, 36 + bob]], 2, M.goblin.dark);
  glow(c, 82, 38 + bob, 3.5, "#ffd23a", "#fff6c0");
  stroke(c, [[78, 47 + bob], [90, 46 + bob]], 1.5, "#140c06");
  stroke(c, [[82, 46 + bob], [83, 50 + bob]], 1.5, "#e8e0c0");
  stroke(c, [[87, 46 + bob], [87, 49 + bob]], 1.5, "#e8e0c0");
  // 手前の腕と錆びた短剣（前に突き出す）
  volume(c, pathSmooth([[76, 54 + bob], [84, 56 + bob], [92, 68 + bob], [98, 74 + bob], [94, 78 + bob], [84, 68 + bob]]), M.goblin, { shade: 3 });
  volume(c, pathPoly([[98, 72 + bob], [118, 58 + bob], [120, 61 + bob], [100, 77 + bob]]), M.rust, { shade: 1.5 });
  stroke(c, [[95, 70 + bob], [100, 79 + bob]], 3, M.leather.dark);
}

// スケルトン（小さな頭蓋骨と大きなあばら、骨盤、ぼろ布。錆びた剣）
function skeleton(c: Ctx, i: number): void {
  const { step, bob } = walkPose(i);
  const bone = (pts: [number, number][], w: number, shade = M.bone.mid) => {
    stroke(c, pts, w + 1.6, M.bone.dark);
    stroke(c, pts, w, shade);
  };
  // 奥の脚・奥の腕
  bone([[60, 88], [56 - step * 5, 103], [56 - step * 6, 117]], 2.6);
  bone([[56, 46 + bob], [50, 62 + bob], [48, 78 + bob]], 2.4);
  // 背骨
  bone([[64, 38 + bob], [64, 86 + bob]], 3, M.bone.light);
  // あばら（すき間から向こうが見える）
  for (const [k, y] of [0, 1, 2, 3, 4].map((k) => [k, 46 + k * 5] as const)) {
    const wdt = 14 - Math.abs(k - 1.5) * 2;
    bone([[64, y + bob], [64 - wdt, y + 3 + bob], [62 - wdt * 0.6, y + 7 + bob]], 2, M.bone.light);
    bone([[64, y + bob], [64 + wdt, y + 3 + bob], [66 + wdt * 0.6, y + 7 + bob]], 2);
  }
  // 骨盤とぼろ布
  volume(c, pathSmooth([[54, 82 + bob], [74, 82 + bob], [76, 90 + bob], [64, 94 + bob], [52, 90 + bob]]), M.bone, { shade: 2.5 });
  volume(c, pathPoly([[52, 88 + bob], [76, 88 + bob], [74, 104], [70, 98], [66, 108], [62, 99], [56, 104]]), M.cloth, { shade: 3 });
  // 手前の脚
  bone([[68, 90], [72 + step * 5, 103], [72 + step * 6, 117]], 2.8, M.bone.light);
  volume(c, pathEllipse(75 + step * 6, 118, 5, 2.5), M.bone, { shade: 1 });
  volume(c, pathEllipse(54 - step * 6, 118, 4, 2.5), M.bone, { shade: 1 });
  // 頭蓋骨（小さめ）と下あご
  volume(c, pathSmooth([[56, 26 + bob], [64, 18 + bob], [76, 22 + bob], [78, 32 + bob], [74, 38 + bob], [60, 38 + bob], [55, 32 + bob]]), M.bone, { shade: 3.5 });
  volume(c, pathPoly([[62, 36 + bob], [76, 35 + bob], [74, 42 + bob], [64, 42 + bob]]), M.bone, { shade: 1.5 });
  flat(c, pathEllipse(66, 29 + bob, 3.5, 3.5), "#0a0806");
  flat(c, pathEllipse(74, 29 + bob, 3, 3.5), "#0a0806");
  glow(c, 66, 29 + bob, 3, "#ff3a2a", "#ffc0a0");
  glow(c, 74, 29 + bob, 2.6, "#ff3a2a", "#ffc0a0");
  // 手前の腕と錆びた剣
  bone([[72, 46 + bob], [80, 60 + bob], [90, 70 + bob]], 2.6, M.bone.light);
  volume(c, pathPoly([[90, 70 + bob], [102, 18 + bob], [106, 19 + bob], [95, 72 + bob]]), M.blade, { shade: 2 });
  flat(c, pathPoly([[97, 46 + bob], [100, 34 + bob], [102, 35 + bob], [99, 48 + bob]]), "rgba(110,60,30,0.7)");
  stroke(c, [[84, 70 + bob], [100, 74 + bob]], 3, M.gold.mid);
}

// 黒い騎士（角のある兜、大きな肩当て、長い脚。ぼろの赤いマントと大剣）
function knight(c: Ctx, i: number): void {
  const { step, bob } = walkPose(i);
  const sway = step * 4;
  // マント（裾がぼろぼろ）
  volume(c, pathPoly([[52, 40 + bob], [76, 40 + bob], [74, 70], [72, 116], [64, 108], [58, 118], [50, 106], [42, 116], [36 - sway, 104], [40, 70]]), M.cape, { shade: 5 });
  // 奥の脚
  volume(c, pathSmooth([[56, 84], [66, 84], [62 - step * 5, 102], [60 - step * 6, 116], [50 - step * 6, 116], [54 - step * 5, 100]]), M.steel, { shade: 3 });
  // 胴鎧（胸を張った逆三角）
  volume(c, pathSmooth([[50, 44 + bob], [82, 44 + bob], [84, 62 + bob], [76, 80 + bob], [56, 80 + bob], [48, 62 + bob]]), M.steel, { shade: 6 });
  stroke(c, [[66, 48 + bob], [66, 78 + bob]], 1.5, M.steel.dark);
  stroke(c, [[54, 60 + bob], [78, 60 + bob]], 1.2, M.steel.dark);
  // 腰の板（草摺）
  volume(c, pathPoly([[54, 78 + bob], [78, 78 + bob], [82, 92], [50, 92]]), M.steel, { shade: 3 });
  stroke(c, [[52, 85 + bob], [80, 85 + bob]], 1.2, M.steel.dark);
  // 手前の脚（すね当てと鉄靴）
  volume(c, pathSmooth([[68, 88], [78, 88], [80 + step * 5, 102], [82 + step * 6, 116], [72 + step * 6, 116], [70 + step * 5, 102]]), M.steel, { shade: 3 });
  volume(c, pathEllipse(80 + step * 6, 117, 7, 3), M.steel, { shade: 1.5 });
  volume(c, pathEllipse(54 - step * 6, 117, 6, 3), M.steel, { shade: 1.5 });
  // 奥の肩当て
  volume(c, pathSmooth([[40, 46 + bob], [48, 36 + bob], [58, 40 + bob], [58, 52 + bob], [44, 54 + bob]]), M.steel, { shade: 3 });
  // 兜：角と面頬、細い目の隙間から光
  volume(c, pathSmooth([[58, 22 + bob], [50, 10 + bob], [62, 18 + bob]]), M.bone, { shade: 1.5 });
  volume(c, pathSmooth([[74, 18 + bob], [86, 6 + bob], [80, 22 + bob]]), M.bone, { shade: 1.5 });
  volume(c, pathSmooth([[58, 22 + bob], [68, 16 + bob], [78, 20 + bob], [80, 32 + bob], [74, 42 + bob], [62, 42 + bob], [57, 32 + bob]]), M.steel, { shade: 4 });
  flat(c, pathPoly([[64, 28 + bob], [80, 27 + bob], [80, 31 + bob], [64, 32 + bob]]), "#050508");
  glow(c, 72, 29 + bob, 4, "#ff4a28", "#ffe0c0");
  glow(c, 78, 29 + bob, 3, "#ff4a28", "#ffe0c0");
  for (const y of [35, 38]) stroke(c, [[70, y + bob], [78, y + bob]], 1, M.steel.dark);
  // 大剣と手前の肩当て
  volume(c, pathPoly([[90, 84 + bob], [98, 10 + bob], [104, 11 + bob], [97, 86 + bob]]), M.blade, { shade: 2 });
  stroke(c, [[86, 80 + bob], [104, 84 + bob]], 4, M.gold.mid);
  volume(c, pathEllipse(94, 82 + bob, 5, 5), M.steel, { shade: 2 });
  stroke(c, [[82, 50 + bob], [92, 70 + bob], [94, 80 + bob]], 6, M.steel.mid);
  volume(c, pathSmooth([[72, 40 + bob], [86, 36 + bob], [94, 46 + bob], [90, 56 + bob], [76, 54 + bob]]), M.steel, { shade: 3 });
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
  canvas.width = canvas.height = DRAW_SIZE;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  drawFrame(c, name, anim, i);
  return pixelize(canvas, DRAW_SIZE / SPRITE_SIZE, PALETTES[name]);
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
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, renderFrame(name, anim, frame))?.setFilter(1); // 1 = NEAREST（ドットをぼかさない）
  }
}
