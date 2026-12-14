// ゲーム全体の調整値。数値調整はここに集約する。

export const RUN_SECONDS = 300;

export const PLAYER = {
  maxHp: 100,
  speed: 180,
  radius: 12,
  pickupRadius: 70, // この距離に入ったジェムは吸い寄せられる
  collectRadius: 16,
};

export const ENEMY = {
  radius: 11,
  // HP = baseHp + hpPerMinute × 分 + hpPerMinuteSq × 分²（0分12 → 1分20 → 3分51 → 5分100）
  // 序盤は軽く、武器が揃う後半ほど伸びる曲線。後半が一撃だと武器の強さの差が出ない
  baseHp: 12,
  hpPerMinute: 6,
  hpPerMinuteSq: 2.3,
  baseSpeed: 60,
  speedPerMinute: 8,
  contactDps: 8, // 接触中に1体あたり毎秒受けるダメージ
  maxAlive: 400,
};

// 湧き間隔（秒）と一度に湧く数。時間経過で線形に変化する。
export const SPAWN = {
  intervalStart: 1.0,
  intervalEnd: 0.25,
  batchStart: 1,
  batchEnd: 6,
};

export const XP = {
  gemValue: 1,
  gemSpeed: 320,
  // レベル n → n+1 に必要な経験値
  toNext: (level: number) => 2 + level * 3,
};

// 入力長制限：重み付き文字数（UTF-8 で 1〜2 バイトの文字は 1、それ以外は 2.5）
export const INPUT_LIMIT = {
  max: 60,
  narrowWeight: 1,
  wideWeight: 2.5,
};

export const WEAPON_SLOTS = 6;

// onHit 効果の強さ
export const EFFECTS = {
  slowFactor: 0.5, // 移動速度の倍率
  slowSeconds: 1.5,
  burnSeconds: 2,
  burnDpsRatio: 0.3, // 命中ダメージに対する毎秒の燃焼ダメージ
  knockback: 24, // px
  chainRange: 120,
  chainRatio: 0.5,
  splitCount: 2,
  splitRatio: 0.4,
};

// 見えるワールドの広さ。これより画面が小さいとカメラを引く（スマホ対策）
export const VIEW = {
  refArea: 1000 * 650, // PC の標準的な画面の面積（px²）
  minShortSide: 560, // 短い辺で最低限見せる幅（ワールド座標）
};
