export interface Vec {
  x: number;
  y: number;
}

export interface Enemy extends Vec {
  id: number; // 武器スクリプトが敵を指すための番号
  hp: number;
  maxHp: number;
  speed: number;
  hitFlash: number; // 被弾表示の残り秒数
  dead: boolean;
  marks: Mark[]; // 武器が付けた状態（止める・遅くする・継続ダメージなど）
  sprite: string; // 見た目の種類（sprites.ts の ART のキー）
  size: number; // 見た目の大きさの倍率
  radius: number; // 当たり判定の半径
  xp: number; // 倒したときに落とす経験値
  contactDps: number; // 接触中に毎秒受けるダメージ
  boss?: string; // ボスなら名前
  phase: number; // 歩きの動きを敵ごとにずらす（0〜1）
}

export interface Gem extends Vec {
  value: number;
  magnet: boolean;
}

export interface Mark {
  kind: "stop" | "slow" | "pull" | "push" | "flee" | "dot" | "weak" | "tag";
  name: string;
  left: number; // 残り秒数
  power: number;
  stacks: number;
  x: number; // pull の中心
  y: number;
  dps: number; // dot の毎秒ダメージ（実数）
  source?: object; // 付けた武器（成績の集計用）
}
