export interface Vec {
  x: number;
  y: number;
}

export interface Enemy extends Vec {
  hp: number;
  maxHp: number;
  speed: number;
  hitFlash: number; // 被弾表示の残り秒数
  dead: boolean;
  slowTimer: number; // 鈍足の残り秒数
  burnTimer: number; // 燃焼の残り秒数
  burnDps: number;
  burnSource?: object; // 燃焼を付けた武器（成績の集計用）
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

export interface Bullet extends Vec {
  vx: number;
  vy: number;
  damage: number;
  pierceLeft: number;
  life: number;
  radius: number;
  color: number;
  hit: Set<Enemy>; // 同じ敵に複数回当たらないように
  source?: object; // 破片を生んだ武器（成績の集計用）
}
