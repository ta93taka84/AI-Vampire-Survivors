// 主人公と敵のドット絵。16×16 の文字列で持ち、起動時にテクスチャへ変換する（画像ファイルなし）。
// 絵はすべて右向き。左を向くときは左右反転して使う。歩き（羽ばたき）は2コマ。
import type Phaser from "phaser";

export const SPRITE_SIZE = 16;
export const SPRITE_SCALE = 3; // 画面上では 48×48 で表示する（2倍だと木に比べて小さすぎた）

type Frame = string[];
interface SpriteDef { palette: Record<string, string>; frames: [Frame, Frame] }

// 共通の輪郭色
const K = "#1b1626";

// 旅の魔法使い：フード付きの青いローブ、魔力の宿る杖
const MAGE: SpriteDef = {
  palette: { k: K, B: "#3c4f8f", b: "#5b74c0", s: "#e9c4a0", e: "#20182a", h: "#e9c4a0", w: "#7a5432", g: "#6fd3ff", G: "#e6fbff", Y: "#d8b25a", f: "#3a2a1e" },
  frames: [
    [
      "................",
      "......kkkk......",
      ".....kBBBBk.....",
      "....kBBBBBBk.gg.",
      "...kBBBBBBBBkGGg",
      "...kBBkkkkkBkgg.",
      "...kBksssssk.w..",
      "...kBksesesk.w..",
      "...kBBksssskkhw.",
      "..kBBBBBBBBBBkw.",
      "..kBbBBBBBBBbkw.",
      "..kBbYYYYYYYbkw.",
      "..kBBBBBBBBBBkw.",
      ".kBBBBBBBBBBBBkw",
      ".kBbBBBBBBBBbBkw",
      "...kfk....kfk.w.",
    ],
    [
      "................",
      "......kkkk......",
      ".....kBBBBk.....",
      "....kBBBBBBk.gg.",
      "...kBBBBBBBBkGGg",
      "...kBBkkkkkBkgg.",
      "...kBksssssk.w..",
      "...kBksesesk.w..",
      "...kBBksssskkhw.",
      "..kBBBBBBBBBBkw.",
      "..kBbBBBBBBBbkw.",
      "..kBbYYYYYYYbkw.",
      "..kBBBBBBBBBBkw.",
      ".kBBBBBBBBBBBBkw",
      ".kBbBBBBBBBBbBkw",
      ".....kfk.kfk..w.",
    ],
  ],
};

// 0〜1分：スライム（伸び縮みして進む）
const SLIME: SpriteDef = {
  palette: { k: K, S: "#5cb85a", s: "#b6f0a0", D: "#3a7f3c", e: "#102010" },
  frames: [
    [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "......kkkk......",
      "....kkSSSSkk....",
      "...kSSsSSSSSk...",
      "..kSSsSSSSSSSk..",
      "..kSSSSSeSSeSk..",
      ".kSSSSSSSSSSSSk.",
      ".kSSSSSSSSSSSSk.",
      ".kDDDDDDDDDDDDk.",
      "..kkkkkkkkkkkk..",
    ],
    [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "......kkkk......",
      "...kkkSSSSkkk...",
      "..kSSsSSSSSSSk..",
      ".kSSsSSSSSSSSSk.",
      ".kSSSSSSeSSeSSk.",
      "kSSSSSSSSSSSSSSk",
      "kDDDDDDDDDDDDDDk",
      ".kkkkkkkkkkkkkk.",
    ],
  ],
};

// 1〜2分：コウモリ（羽ばたく）
const BAT: SpriteDef = {
  palette: { k: K, W: "#4a3060", P: "#7a4a9a", e: "#ff5050", t: "#f0f0f0" },
  frames: [
    [
      "................",
      "................",
      "k..............k",
      "kk............kk",
      "kWk..........kWk",
      "kWWk..kkkk..kWWk",
      "kWWWkkPPPPkkWWWk",
      ".kWWkPePPePkWWk.",
      "..kkkPPPPPPkkk..",
      ".....kPttPk.....",
      "......kkkk......",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    [
      "................",
      "................",
      "................",
      "................",
      "................",
      "......kkkk......",
      "....kkPPPPkk....",
      "..kkWPePPePWkk..",
      ".kWWWkPPPPkWWWk.",
      "kWWWk.kPPk.kWWWk",
      "kWWk..kttk..kWWk",
      "kWk..........kWk",
      "kk............kk",
      "................",
      "................",
      "................",
    ],
  ],
};

// 2〜3分：ゴブリン（短剣を持つ）
const GOBLIN: SpriteDef = {
  palette: { k: K, G: "#6fa040", e: "#ffdd33", t: "#f0e6c0", T: "#7a5232", b: "#3a2a1e", d: "#c8ccd8" },
  frames: [
    [
      "................",
      "................",
      "....kkkkkkk.....",
      ".kkkGGGGGGGkkk..",
      ".kGkGGGGGGGkGk..",
      "..kkGGeGGeGkk...",
      "....kGGttGGk....",
      ".....kkkkkk.....",
      "....kTTTTTTk....",
      "...kGkTTTTkGk...",
      "...kGkTTTTkGkd..",
      "....kTTbTTTk.d..",
      "....kTTTTTTk....",
      "....kkGkkGkk....",
      "....kGGk.kGGk...",
      "....kkk..kkkk...",
    ],
    [
      "................",
      "................",
      "....kkkkkkk.....",
      ".kkkGGGGGGGkkk..",
      ".kGkGGGGGGGkGk..",
      "..kkGGeGGeGkk...",
      "....kGGttGGk....",
      ".....kkkkkk.....",
      "....kTTTTTTk....",
      "...kGkTTTTkGk...",
      "...kGkTTTTkGkd..",
      "....kTTbTTTk.d..",
      "....kTTTTTTk....",
      "....kkGkkGkk....",
      "...kGGk...kGGk..",
      "...kkk....kkk...",
    ],
  ],
};

// 3〜4分：スケルトン（赤く光る目、剣）
const SKELETON: SpriteDef = {
  palette: { k: K, W: "#e6e0cc", r: "#ff4040", s: "#9aa0b0" },
  frames: [
    [
      ".....kkkkk......",
      "....kWWWWWk.....",
      "...kWWWWWWWk....",
      "...kWkrWWkrWk...",
      "...kWWWkkWWWk...",
      "....kWkWkWkk....",
      ".....kkkkkk.....",
      "......kWk.......",
      "...kkkWWWkkk..s.",
      "..kWkWkWkWkWk.s.",
      "..kWkkWWWkkWk.s.",
      "....kWkWkWk...s.",
      ".....kWWWk......",
      ".....kWkWk......",
      ".....kWkWk......",
      "....kkk.kkk.....",
    ],
    [
      ".....kkkkk......",
      "....kWWWWWk.....",
      "...kWWWWWWWk....",
      "...kWkrWWkrWk...",
      "...kWWWkkWWWk...",
      "....kWkWkWkk....",
      ".....kkkkkk.....",
      "......kWk.......",
      "...kkkWWWkkk..s.",
      "..kWkWkWkWkWk.s.",
      "..kWkkWWWkkWk.s.",
      "....kWkWkWk...s.",
      ".....kWWWk......",
      "....kWk.kWk.....",
      "....kWk..kWk....",
      "...kkk....kkk...",
    ],
  ],
};

// 4分〜：鎧の騎士（赤い羽根飾り、兜の奥で光る目、剣）
const KNIGHT: SpriteDef = {
  palette: { k: K, A: "#6e7488", a: "#9aa2b8", c: "#c9a24a", e: "#ff6040", r: "#b8323a", S: "#c8ccd8" },
  frames: [
    [
      "......rr........",
      ".....rrr........",
      "....kkkkkk......",
      "...kAAAAAAk.....",
      "..kAAAAAAAAk....",
      "..kAkeeeekAk....",
      "..kAAAAAAAAk....",
      "...kkAAAAkk.....",
      "..kAaAAAAAaAk...",
      ".kAAkAAAAAkAAk..",
      ".kAAkAcAcAkAAkS.",
      "..kkkAAAAAkkk.S.",
      "....kAAAAAk...S.",
      "....kAkkkAk.....",
      "....kAk.kAk.....",
      "...kkkk.kkkk....",
    ],
    [
      "......rr........",
      ".....rrr........",
      "....kkkkkk......",
      "...kAAAAAAk.....",
      "..kAAAAAAAAk....",
      "..kAkeeeekAk....",
      "..kAAAAAAAAk....",
      "...kkAAAAkk.....",
      "..kAaAAAAAaAk...",
      ".kAAkAAAAAkAAk..",
      ".kAAkAcAcAkAAkS.",
      "..kkkAAAAAkkk.S.",
      "....kAAAAAk...S.",
      "....kAkkkAk.....",
      "...kAk...kAk....",
      "..kkkk...kkkk...",
    ],
  ],
};

export const PLAYER_SPRITE = "mage";
// 出現時刻（分）ごとの敵の種類。添字 = 分（4分以降は最後のまま）
export const ENEMY_SPRITES = ["slime", "bat", "goblin", "skeleton", "knight"] as const;
// 羽ばたきは歩きより速く
export const ANIM_FPS: Record<string, number> = { mage: 6, slime: 4, bat: 10, goblin: 7, skeleton: 6, knight: 5 };

export const SPRITE_DEFS: Record<string, SpriteDef> = { mage: MAGE, slime: SLIME, bat: BAT, goblin: GOBLIN, skeleton: SKELETON, knight: KNIGHT };

export function frameKey(name: string, frame: number): string {
  return `sprite:${name}:${frame}`;
}

export function makeSprites(scene: Phaser.Scene): void {
  for (const [name, def] of Object.entries(SPRITE_DEFS)) {
    def.frames.forEach((rows, i) => {
      const key = frameKey(name, i);
      if (scene.textures.exists(key)) return;
      const tex = scene.textures.createCanvas(key, SPRITE_SIZE, SPRITE_SIZE)!;
      const c = tex.getContext();
      rows.forEach((row, y) => {
        for (let x = 0; x < SPRITE_SIZE; x++) {
          const color = def.palette[row[x]];
          if (!color) continue;
          c.fillStyle = color;
          c.fillRect(x, y, 1, 1);
        }
      });
      tex.refresh();
      // 拡大してもぼやけないように（ドット絵のくっきりさを保つ）
      tex.setFilter(1 as Phaser.Textures.FilterMode); // 1 = NEAREST（テストで Phaser 本体を読み込まないよう数値で指定）
    });
  }
}

// テスト用：全フレームが 16×16 で、使っている文字がすべてパレットにあるか
export function validateSprites(): string[] {
  const errors: string[] = [];
  for (const [name, def] of Object.entries(SPRITE_DEFS)) {
    def.frames.forEach((rows, i) => {
      if (rows.length !== SPRITE_SIZE) errors.push(`${name}:${i} の行数が ${rows.length}`);
      rows.forEach((row, y) => {
        if (row.length !== SPRITE_SIZE) errors.push(`${name}:${i} の ${y} 行目の長さが ${row.length}`);
        for (const ch of row) if (ch !== "." && !def.palette[ch]) errors.push(`${name}:${i} に未定義の色 ${ch}`);
      });
    });
  }
  return errors;
}
