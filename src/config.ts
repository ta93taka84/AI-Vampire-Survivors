// ゲーム全体の調整値。数値調整はここに集約する。

export const RUN_SECONDS = 300;

export const PLAYER = {
  maxHp: 100,
  speed: 180,
  radius: 12,
  pickupRadius: 110, // この距離に入ったジェムは吸い寄せられる
  collectRadius: 16,
};

export const ENEMY = {
  radius: 11, // 大きさ1倍のときの当たり判定の半径
  // HP = baseHp + hpPerMinute × 分 + hpPerMinuteSq × 分²（0分12 → 1分24 → 3分68 → 5分140）
  // 序盤は軽く、武器が揃う後半ほど伸びる曲線。後半が一撃だと武器の強さの差が出ない
  baseHp: 12,
  hpPerMinute: 8,
  hpPerMinuteSq: 3.5, // 5分目で約150（武器が揃った後半に、雑魚も脅威として残るように）
  baseSpeed: 60,
  speedPerMinute: 14, // 5分目には一番速い敵（蝙蝠）が主人公より速くなり、逃げ回るだけでは済まない
  contactDps: 8, // 接触中に1体あたり毎秒受けるダメージ（ボスは BOSSES の値）
  maxAlive: 300,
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
  { sprite: "dragon", name: "ドラゴン", at: 240, hp: 8000, xp: 100, size: 3, speed: 0.5, contactDps: 35, pause: 10 },
] as const;

// 湧き間隔（秒）と一度に湧く数。時間経過で線形に変化する。
export const SPAWN = {
  intervalStart: 0.7, // 序盤に敵が少なすぎると最初のレベルアップまで退屈
  intervalEnd: 0.25,
  batchStart: 1,
  batchEnd: 4, // 終盤に画面が敵で埋まり、ボスも逃げ道も見えなくなるのを防ぐ
  bossPause: 8, // ボスが出てから（ボスに pause があればその秒数）通常の敵を湧かせない秒数（ボス戦を主役にする）
};

// 動き方で差が出るようにする調整
export const RISK = {
  payFloor: 0.5, // 武器の代償（g.pay）はこの割合の HP より下では払わない
  payFloorFirst: 0.7, // 武器が1本だけの間の下限（最初の1本が代償の武器でも序盤で詰まないように）
  payNear: 150, // この距離に敵がいないときは払わない（何も倒さずに払い続けないように）
  stillAfter: 2, // 立ち止まってこの秒数を過ぎると…
  stillSpeedUp: 1.0, // 雑魚を速く寄せても武器に早く倒されるだけで得になるため、罰はボスの突進で与える（BOSS_CHARGE.everyStill） // 敵がこの倍率で速く寄ってくる（動かないのが一番強い、を防ぐ）
  contactMax: 3, // 通常の敵の接触ダメージは同時にこの体数分まで（囲まれても抜け出す時間を残す）
  firstWeaponContact: 0.5, // 武器が1本だけの間の、通常の敵の接触ダメージの倍率
  gemMax: 150, // 場のジェムがこれを超えたら、古いものを近くのジェムにまとめる（大きなジェムになる）
};

// 回復の手段（武器の回復とは別）。HP が減ったまま何分も続くのを防ぐ
export const RECOVERY = {
  perLevelUp: 2, // 1回の遊びで50回ほど上がるので小さめ
  bossKill: 40,
};

// ボスは触れ続けるあいだ削るのではなく、1回ずつ当たって弾き飛ばす（一瞬で溶けないように）
export const BOSS_HIT = {
  damageRate: 0.6, // 1回の当たり = contactDps × この値
  invincible: 1.4, // 当たったあとの無敵時間（秒）。短いと弾かれた先でまた当たる
  knockback: 70, // プレイヤーを弾く距離
};

// ボスの突進。止まって向きを赤い線で知らせてから、まっすぐ走る（逃げ回るだけ・張り付くだけでは済まないように）
export const BOSS_CHARGE = {
  every: 6, // 歩く秒数
  everyStill: 2, // 主人公が立ち止まっている間の歩く秒数（動かないと突進を浴び続ける）
  overdue: 15, // 次のボスの時刻をこれだけ過ぎても前のボスが生きていたら、前のボスは去り次が出る
  windup: 0.8, // 止まって狙う秒数
  dash: 1, // 走る秒数
  speedMul: 4, // 走るときの速さ（普段の何倍か）
  minGap: 10, // 前のボスを倒してから次のボスが出るまでの最短秒数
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

// 回復（武器のコードの g.heal）。全武器を合わせた毎秒の上限。武器の箱の側の上限（LIMITS.healPerCall）と同じ値
export const EFFECTS = {
  healCapPerSec: 5,
};

// 見えるワールドの広さ。これより画面が小さいとカメラを引く（スマホ対策）
export const VIEW = {
  refArea: 1000 * 650, // PC の標準的な画面の面積（px²）
  minShortSide: 560, // 短い辺で最低限見せる幅（ワールド座標）
};
