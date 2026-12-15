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
  radius: 11, // 大きさ1倍のときの当たり判定の半径
  // HP = baseHp + hpPerMinute × 分 + hpPerMinuteSq × 分²（0分12 → 1分20 → 3分51 → 5分100）
  // 序盤は軽く、武器が揃う後半ほど伸びる曲線。後半が一撃だと武器の強さの差が出ない
  baseHp: 12,
  hpPerMinute: 6,
  hpPerMinuteSq: 2.3,
  baseSpeed: 60,
  speedPerMinute: 8,
  contactDps: 8, // 接触中に1体あたり毎秒受けるダメージ（ボスは BOSSES の値）
  maxAlive: 400,
};

// 敵の種類ごとの違い。出現した時刻（分）で決まる（添字 = 分、4分以降は最後のまま）。
// size は見た目と当たり判定の大きさの倍率、hp・speed は時間で伸びる基本値への倍率、xp は落とす経験値
export const ENEMY_KINDS = [
  { sprite: "slime", size: 1.0, hp: 1.0, speed: 0.8, xp: 1 },
  { sprite: "bat", size: 0.8, hp: 0.6, speed: 1.4, xp: 1 },
  { sprite: "goblin", size: 0.9, hp: 1.0, speed: 1.0, xp: 1 },
  { sprite: "skeleton", size: 1.0, hp: 1.5, speed: 0.9, xp: 2 },
  { sprite: "knight", size: 1.2, hp: 3, speed: 0.75, xp: 3 },
] as const;

// ボス。決まった時刻（秒）に1体だけ現れる。HP は固定値、speed は通常の敵の基本値への倍率
export const BOSSES = [
  { sprite: "ogre", name: "オーガ", at: 90, hp: 600, xp: 15, size: 2, speed: 0.7, contactDps: 20 },
  { sprite: "lich", name: "死霊の魔術師", at: 180, hp: 2000, xp: 40, size: 2.5, speed: 0.6, contactDps: 30 },
  { sprite: "dragon", name: "ドラゴン", at: 270, hp: 5000, xp: 100, size: 3, speed: 0.5, contactDps: 45 },
] as const;
export const BOSS_KNOCKBACK = 0.2; // ボスへのノックバックの効き（通常の敵に対する倍率）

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
  lifestealRatio: 0.03, // 吸血：与えたダメージのうち HP に戻る割合
  regenPerSec: 0.5, // 自動回復：その効果を持つ武器1つあたりの毎秒の回復量
  healCapPerSec: 5, // 吸血と自動回復を合わせた、毎秒の回復量の上限
};

// 見えるワールドの広さ。これより画面が小さいとカメラを引く（スマホ対策）
export const VIEW = {
  refArea: 1000 * 650, // PC の標準的な画面の面積（px²）
  minShortSide: 560, // 短い辺で最低限見せる幅（ワールド座標）
};
