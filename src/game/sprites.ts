// 主人公と敵の絵。1体1枚のドット絵（40×40 マス、ボスは ART ごとの大きさ）。絵のないキャラは仮の丸を表示する。
// 光は左上から。輪郭はその素材のいちばん暗い色で締める。絵はすべて右向き（コウモリだけ正面）。
// 歩きのコマは作らず、揺れや伸び縮みは表示側（characters.ts）で付ける。
import type Phaser from "phaser";
import { BOSSES, ENEMY_KINDS } from "../config";

export const SPRITE_SIZE = 40; // 大きさ1倍のキャラのマス目
export const SPRITE_SCALE = 2; // 1マスを2ピクセルで表示する（全キャラ共通の整数倍。ドットの大きさをそろえる）
export const FOOT_MARGIN = 1; // 絵の下端から足元までのマス

export const PLAYER_SPRITE = "mage";
// 出現時刻（分）ごとの敵の種類。添字 = 分（4分以降は最後のまま）
export const ENEMY_SPRITES = ["slime", "bat", "goblin", "skeleton", "knight"] as const;
export const BOSS_SPRITES = ["ogre", "lich", "dragon"] as const;
export type SpriteName = typeof PLAYER_SPRITE | (typeof ENEMY_SPRITES)[number] | (typeof BOSS_SPRITES)[number];
export const ALL_SPRITES: SpriteName[] = [PLAYER_SPRITE, ...ENEMY_SPRITES, ...BOSS_SPRITES];

export interface PixelArt {
  size?: number; // マス目（省略時 SPRITE_SIZE）
  palette: Record<string, string>; // 1文字 → 色。"." は透明
  top: number; // rows の1行目が何行目か
  rows: string[]; // 読みやすさのため10マスごとに "|" で区切る（読み込み時に取り除く）
  mirror?: Record<string, string>; // あれば左半分だけ描き、右半分は左右反転して色を置き換える（右側は影になる）
  patches?: { x: number; y: number; rows: string[] }[]; // 左右反転のあとに上から重ねる部分（持ち物など）。"." は重ねない
}

// ドット絵。絵のないキャラは仮の丸で表示する
export const ART: Partial<Record<SpriteName, PixelArt>> = {
  // 主人公：旅の魔法使い（フード付きローブ、白いひげ、水晶の杖）。pixel-art-studio の採点 90/100
  mage: {
    palette: {
      "0": "#151425", "1": "#262646", "2": "#34457a", "3": "#4c6aa8", "4": "#8aa6d0", // ローブ（0 が最暗）
      s: "#5a2e2c", t: "#b06a50", u: "#e8b088", // 肌
      g: "#6e6772", h: "#d8d0bc", // ひげ
      w: "#3d2528", x: "#7a4a2c", // 木・革
      y: "#8a5a24", z: "#e8c060", // 金
      c: "#2a8ac0", d: "#c8f4ff", // 水晶・目の光
    },
    top: 1,
    rows: [
      "..........|..........|.........3|0.........",
      "..........|..........|........3d|c0........",
      "..........|..........|.......3dd|cc0.......",
      "..........|..........|.......3dc|cc0.......",
      "..........|...41.....|........3c|c0........",
      "..........|...44431..|........yz|zy........",
      "..........|...4444331|.........x|w.........",
      "..........|..44443333|40.......x|w.........",
      "..........|..44433332|220......x|w.........",
      "..........|..44333322|1120.....x|w.........",
      "..........|..44333220|0020.....x|w.........",
      "..........|.443332200|d0tus....x|w.........",
      "..........|.44332210s|tuuts....x|w.........",
      "..........|.43332210h|hhhgs....x|w.........",
      "..........|44332210gh|hhhg0....x|w.........",
      ".........4|4433221ghh|hhg320...x|w.........",
      "........44|4333221ghh|hg33210..x|w.........",
      "........44|33332221gh|g234320..x|w.........",
      "........44|33332221zg|12343210.x|w.........",
      "........44|33322221z1|22333221tu|ts........",
      "........44|33322221z1|12222210st|ts........",
      "........44|3xxxxwwyzy|www0.....x|w.........",
      "........44|33332221z2|2210.....x|w.........",
      ".......443|33332221z3|22110....x|w.........",
      ".......443|33432212z3|32210....x|w.........",
      ".......443|33432212z3|322110...x|w.........",
      "......4433|34432112z3|332210...x|w.........",
      "......4433|34332122z4|332210...x|w.........",
      "......4433|44322123z4|3322110..x|w.........",
      ".....44333|43321123z4|3332210..x|w.........",
      ".....44334|43221223z3|4332210..x|w.........",
      ".....43334|33211233z3|43322110.x|w.........",
      "....443344|32212233z3|34322110.x|w.........",
      "....433343|32112233z3|33322210.x|w.........",
      "....3zzzzz|zzzzzzzzzy|yyyyyyy0.x|w.........",
      ".....31111|1111111111|1111110..x|w.........",
      ".........w|xxww....wx|xwww.....x|w.........",
      "........3w|wwww0..3ww|wwww0....w|w.........",
    ],
  },
  // スライム：緑の酸性ゼリー。左上から光、右下に照り返しの透け、中に沈んだ頭骨。採点 100/100
  slime: {
    palette: {
      "0": "#0f1c2c", "1": "#173f48", "2": "#22704f", "3": "#46a248", "4": "#90cf4e", "5": "#e6f5a0", // ゼリー（0 が最暗）
      k: "#4f6c4c", l: "#86a272", m: "#173330", // 沈んだ骨・目の穴
    },
    top: 18,
    rows: [
      "..........|..........|33533320..|..........",
      "..........|.....43334|5543333220|..........",
      "..........|..43443345|5443333222|0.........",
      "..........|4444444344|4443332221|20........",
      ".........4|4444444344|4433332221|20........",
      "........44|4444443344|4333mm2mm1|20........",
      ".......444|4444433333|3333m52m51|20........",
      "......4444|4444333333|3322mm1mm1|20........",
      "......4444|4443333333|2222111111|20........",
      ".....44444|4333345333|3211111111|120.......",
      ".....33433|333kk34333|3222111111|120.......",
      ".....33333|33kllllk32|2222222211|120.......",
      ".....33333|3kllllllk2|2222222145|120.......",
      ".....33333|3klmmlmmk2|2222221134|120.......",
      "....433333|3klmmlmmk2|2222211111|120.......",
      "...4423333|33kllllk22|22ll111111|111320....",
      "...3332222|222klkl222|22kkl11111|1122220...",
      "...2222222|2222222222|1111111111|1122120...",
      "...2212222|2222222211|1111111111|1112220...",
      "...0022222|2222222222|2222222222|222000....",
      ".....00000|0000000000|0000000000|000.......",
    ],
  },
};

// キャラごとのマス目 = 40 × 大きさの倍率（config.ts）。表示は全員2倍なので、大きいキャラほどマス目が多い
const GRID: Record<string, number> = { [PLAYER_SPRITE]: SPRITE_SIZE };
for (const k of [...ENEMY_KINDS, ...BOSSES]) GRID[k.sprite] = Math.round(SPRITE_SIZE * k.size);

export const sizeOf = (name: SpriteName): number => ART[name]?.size ?? GRID[name] ?? SPRITE_SIZE;

// 絵が入るまでの仮の色
const PLACEHOLDER: Record<SpriteName, string> = {
  mage: "#4a6ad0", slime: "#4fa344", bat: "#6a4a8a", goblin: "#8aa040", skeleton: "#d8d0b4",
  knight: "#6a7288", ogre: "#a06a40", lich: "#7a4aa0", dragon: "#b84a2a",
};

// 区切りを取り除き、左右反転の指定があれば右半分を作って、40×40 の行にそろえる
export function gridOf(name: SpriteName): string[] {
  const art = ART[name];
  if (!art) return [];
  const n = sizeOf(name);
  const grid = Array.from({ length: n }, () => ".".repeat(n));
  art.rows.forEach((raw, i) => {
    let row = raw.replaceAll("|", "");
    if (art.mirror) {
      const map = art.mirror;
      row += [...row].reverse().map((ch) => map[ch] ?? ch).join("");
    }
    grid[art.top + i] = row;
  });
  for (const p of art.patches ?? []) {
    p.rows.forEach((raw, i) => {
      const cells = [...grid[p.y + i]];
      [...raw.replaceAll("|", "")].forEach((ch, j) => { if (ch !== ".") cells[p.x + j] = ch; });
      grid[p.y + i] = cells.join("");
    });
  }
  return grid;
}

export function renderSprite(name: SpriteName): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = sizeOf(name);
  const c = canvas.getContext("2d")!;
  const art = ART[name];
  if (!art) {
    // 仮の丸：足元に置いた輪郭付きの円（マス目の大きさに合わせる）
    const n = canvas.width;
    const r = n * 0.2;
    c.fillStyle = "#0a0a0e";
    c.beginPath();
    c.arc(n / 2, n - 1 - r, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = PLACEHOLDER[name];
    c.beginPath();
    c.arc(n / 2, n - 1 - r, r - 1, 0, Math.PI * 2);
    c.fill();
    return canvas;
  }
  const { palette } = art;
  gridOf(name).forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      c.fillStyle = palette[ch];
      c.fillRect(x, y, 1, 1);
    });
  });
  return canvas;
}

export function spriteKey(name: SpriteName): string {
  return `sprite:${name}`;
}

export function makeSprites(scene: Phaser.Scene): void {
  for (const name of ALL_SPRITES) {
    const key = spriteKey(name);
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, renderSprite(name))?.setFilter(1); // 1 = NEAREST（ドットをぼかさない）
  }
}
