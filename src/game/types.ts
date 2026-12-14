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
  kind: number; // 見た目の種類（ENEMY_SPRITES の添字。出現した時刻で決まる）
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
