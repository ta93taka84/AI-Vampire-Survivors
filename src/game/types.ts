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
  hit: Set<Enemy>; // 同じ敵に複数回当たらないように
}
