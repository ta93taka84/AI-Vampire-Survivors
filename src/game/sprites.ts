// 主人公と敵の絵。1体1枚のドット絵（40×40 マス、ボスは ART ごとの大きさ）。今は白紙で、仮の丸を表示する。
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

// ドット絵（白紙に戻したので今は空）。絵のないキャラは仮の丸で表示する
export const ART: Partial<Record<SpriteName, PixelArt>> = {};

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
