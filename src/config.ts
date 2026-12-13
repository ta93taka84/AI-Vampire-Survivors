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
  baseHp: 10,
  hpPerMinute: 8, // 1分ごとに加算される HP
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
