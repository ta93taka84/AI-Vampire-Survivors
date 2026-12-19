// 試しの戦闘：決まった配置の敵と決まった主人公の動きで 10 秒戦わせ、武器の強さを測る。
// 測った強さが目標に合うよう、ダメージの倍率（scale）を決める。
import { moveEnemy, stepMarks, weakness } from "../../game/marks";
import type { Enemy } from "../../game/types";
import { BASE_DAMAGE, LIMITS } from "./api";
import { ScriptCore, type World } from "./engine";
import { ScriptBox } from "./sandbox";

export const SIM = {
  seconds: 10,
  dt: 1 / 30,
  small: { count: 40, hp: 300, softHp: 60, softSpread: 60, speed: 50, radius: 11 }, // 柔らかい敵の HP は softHp±softSpread/2 に散らす（ちょうどの値で倒せる・倒せないの崖を作らない）
  tank: { count: 2, hp: 600, speed: 30, radius: 22 },
  circleSeconds: 5, // 前半は円を描いて歩き、後半は近くの敵の重心から逃げる（実際のプレイヤーの動きに近づける）
  fleeSpeed: 150,
  fleeNear: 260,
  circleRadius: 120,
  circleSpeed: 1.5, // ラジアン毎秒（約 180px/秒）
  hurtEvery: 1, // 毎秒この量のダメージを受けたことにする
  hurtAmount: 5,
  playerHp: 100,
  payFloor: 0.5, // ゲーム（config.ts の RISK.payFloor）と同じ。代償はこの割合より下では払わない
  playerMaxHp: 100,
  near: 320, // 状態の効き目を数える範囲（主人公からの距離）
  // 状態・回復・代償をダメージに換算する重み（10秒間の合計に対して）
  // 2026-12-18 に後半を「逃げる」にして当たる量が約 2.2 分の 1 になったので、目標と一緒に 0.45 倍にした（旧: 15, 10, 8, 4, 3, 3）
  worth: { stop: 6.75, slow: 4.5, move: 3.6, weak: 1.8, heal: 1.35, pay: 1.35 }, // weak は他の武器の分も強くするので数える
};

// 強さの目標（10秒で与える「ダメージ換算」の合計。基準ダメージ BASE_DAMAGE のとき）。
// tier 0 → low、tier 1 → high。旧方式の武器（強さの下限 1.2・上限 2.6）を同じ試しの戦闘で測った中央値 1339・9960 に合わせた（2026-12-16、モックの言葉28個）
// 2026-12-18：試しの戦闘の後半を「逃げる」に変えて全体の当たる量が約 2.2 分の 1 になったため、倍率が変わらないよう 1350・10000 から下げた
export const TARGET = { low: 560, high: 4600 };
// 上限は 8 倍（1発しか撃たない武器が一撃で敵を倒しすぎないように。2026-12-16 の実データで 20 倍に張り付く武器があった）
export const SCALE_RANGE = { min: 0.05, max: 8 };
const OVERPOWER = 1.0; // 状態・回復だけで目標を超えたら不合格（ダメージの倍率では弱められない）
// 止める・動かす効果の量の上限（敵×秒、10秒間）。段階によらない。近くの敵をずっと止め続ける武器は無敵になるため
export const CONTROL_CAP = 120;
// 上限をわずかに超えただけでやり直す（応答待ちがほぼ倍になる）のを避けるゆとり
export const CONTROL_SLACK = 1.1;
const SEARCH_STEPS = 8; // 状態だけで目標のこの倍を超えたら不合格（倍率では弱められない）

export interface SimReport {
  damage: number; // 与えたダメージ（倒した敵の余りも数える）
  stop: number; slow: number; move: number; weak: number; // 敵×秒（slow・weak は強さを掛ける）
  heal: number; pay: number;
  utility: number; // 状態・回復・代償の換算値
  kills: number;
  errors: number;
  lastError: string;
  ms: number; // スクリプトの実行に使った時間
  calls: number;
  broken: string | null;
}

export type Measure =
  | { ok: true; scale: number; tame: number; cooldown: number; report: SimReport }
  | { ok: false; error: string; report?: SimReport };

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function targetOf(tier: number): number {
  // 強さは掛け算で感じるので、間は等比で埋める（旧方式の中間 1.9 の中央値 4141、等比の中間 3674）
  const t = Math.min(1, Math.max(0, tier));
  return TARGET.low * Math.pow(TARGET.high / TARGET.low, t);
}

// 1回分の試しの戦闘（unit = 基準ダメージ 1 の実数）
export function runSim(code: string, cooldown: number, unit: number, seed = 1, tame = 1): SimReport | { error: string } {
  const box = ScriptBox.create(code, seed);
  if ("error" in box) return box;
  const rng = mulberry(seed * 7919 + 13);
  const owner = {};
  const core = new ScriptCore(box, owner, rng);
  let nextId = 1;
  const spawn = (kind: { hp: number; speed: number; radius: number }, near: boolean): Enemy => {
    const a = rng() * Math.PI * 2;
    // 雑魚の半分は柔らかい（倒した時の効果を測るため）。残りは硬め（倒しすぎで当たる数が減り、倍率と強さが比例しなくなるのを防ぐ）
    const hp = kind === SIM.small && nextId % 2 === 0 ? SIM.small.softHp + (rng() - 0.5) * SIM.small.softSpread : kind.hp;
    const r = near ? 140 + rng() * 120 : 260 + rng() * 140;
    return {
      id: nextId++, x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r, hp, maxHp: hp,
      speed: kind.speed, hitFlash: 0, dead: false, marks: [], sprite: "slime", size: 1, radius: kind.radius,
      xp: 0, contactDps: 0, phase: 0, boss: kind === SIM.tank ? "試し" : undefined,
    };
  };
  const player = { x: SIM.circleRadius, y: 0, hp: SIM.playerHp, maxHp: SIM.playerMaxHp };
  const enemies: Enemy[] = [];
  for (let i = 0; i < SIM.small.count; i++) enemies.push(spawn(SIM.small, i % 2 === 0));
  for (let i = 0; i < SIM.tank.count; i++) enemies.push(spawn(SIM.tank, true));

  const rep: SimReport = { damage: 0, stop: 0, slow: 0, move: 0, weak: 0, heal: 0, pay: 0, utility: 0, kills: 0, errors: 0, lastError: "", ms: 0, calls: 0, broken: null };
  let healBudget = 0;
  const hit = (e: Enemy, amount: number) => {
    if (e.dead || amount <= 0) return false;
    // 倒した敵の余りも数える（倍率にほぼ比例させ、強さを安定して合わせるため）
    const real = amount * weakness(e);
    e.hp -= real;
    rep.damage += real;
    if (e.hp <= 0) {
      e.dead = true;
      rep.kills += 1;
      core.notifyKill(e, player); // 継続ダメージで倒れたときも（ゲームと同じ）
      return true;
    }
    return false;
  };
  let time = 0;
  let dirX = 0, dirY = 1;
  const world: World = {
    player, moving: true, dirX: 0, dirY: 1, time: 0, enemies,
    damage: (e, amount) => hit(e, amount),
    heal: (n) => {
      const v = Math.min(n, LIMITS.healPerCall, healBudget, player.maxHp - player.hp);
      if (v <= 0) return;
      healBudget -= v;
      player.hp += v;
      rep.heal += v;
    },
    pay: (n) => {
      const v = Math.min(n, player.hp - player.maxHp * SIM.payFloor);
      if (v <= 0) return;
      player.hp -= v;
      rep.pay += v;
    },
    objectCount: () => core.objectCount,
  };

  let hurtTimer = SIM.hurtEvery;
  const steps = Math.round(SIM.seconds / SIM.dt);
  for (let i = 0; i < steps; i++) {
    const dt = SIM.dt;
    time += dt;
    healBudget = Math.min(LIMITS.healPerCall, healBudget + LIMITS.healPerCall * dt);
    const moving = true;
    if (time >= SIM.circleSeconds) {
      // 近くの敵の重心の反対へ逃げる
      let cx = 0, cy = 0, n = 0;
      for (const e of enemies) {
        if (e.dead || (e.x - player.x) ** 2 + (e.y - player.y) ** 2 > SIM.fleeNear ** 2) continue;
        cx += e.x; cy += e.y; n++;
      }
      if (n > 0) {
        const fx = player.x - cx / n, fy = player.y - cy / n, d = Math.hypot(fx, fy) || 1;
        dirX = fx / d;
        dirY = fy / d;
        player.x += dirX * SIM.fleeSpeed * dt;
        player.y += dirY * SIM.fleeSpeed * dt;
      }
    } else {
      const a = time * SIM.circleSpeed;
      const nx = Math.cos(a) * SIM.circleRadius, ny = Math.sin(a) * SIM.circleRadius;
      const d = Math.hypot(nx - player.x, ny - player.y) || 1;
      dirX = (nx - player.x) / d;
      dirY = (ny - player.y) / d;
      player.x = nx;
      player.y = ny;
    }
    world.moving = moving;
    world.dirX = dirX;
    world.dirY = dirY;
    world.time = time;
    hurtTimer -= dt;
    if (hurtTimer <= 0) {
      hurtTimer += SIM.hurtEvery;
      player.hp = Math.max(1, player.hp - SIM.hurtAmount);
      core.onHurt(SIM.hurtAmount);
    }

    core.update(dt, world, { cooldown, unit, level: 1, awakened: false, tame });

    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.dead) {
        stepMarks(e, dt, (en, amount) => hit(en, amount));
        if (!e.dead) {
          countMarks(e, player, dt, rep);
          moveEnemy(e, player, dt, e.speed);
          // 主人公に重ならない（くっついたまま当たり放題にならないように）
          const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy) || 1;
          const min = e.radius + 12;
          if (d < min) {
            e.x = player.x + (dx / d) * min;
            e.y = player.y + (dy / d) * min;
          }
        }
      }
      if (e.dead) enemies[j] = spawn(e.boss ? SIM.tank : SIM.small, true); // 倒したら近くに同じ敵が出る（敵の数を一定に保つ）
    }
    if (core.broken) break;
  }
  const w = SIM.worth;
  rep.utility = w.stop * rep.stop + w.slow * rep.slow + w.move * rep.move + w.weak * rep.weak + w.heal * rep.heal - w.pay * rep.pay;
  rep.errors = core.errors;
  rep.lastError = core.lastError;
  rep.ms = box.totalMs;
  rep.calls = box.calls;
  rep.broken = core.broken;
  core.dispose();
  return rep;
}

function countMarks(e: Enemy, p: { x: number; y: number }, dt: number, rep: SimReport): void {
  if (e.marks.length === 0) return;
  if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 > SIM.near ** 2) return;
  let stop = false, slow = 0, move = false, weak = 0;
  for (const m of e.marks) {
    if (m.kind === "weak") weak = Math.max(weak, m.power);
    else if (m.kind === "stop") stop = true;
    else if (m.kind === "slow") slow = Math.max(slow, m.power);
    else if (m.kind === "pull" || m.kind === "push" || m.kind === "flee") move = true;
  }
  const k = e.boss ? 2 : 1; // 硬い敵を抑えるのは価値が高い
  if (stop) rep.stop += dt * k;
  else if (slow > 0) rep.slow += slow * dt * k;
  if (move) rep.move += dt * k;
  rep.weak += weak * dt * k;
}

// 強すぎる印・回復は作り直さず（約10秒待たせる）、印の時間と回復を縮めて合わせる。この倍率まで縮める
export const TAME_MIN = 0.2;
const TAME_STEPS = 5;
// 倍率を一番下げても強すぎる武器は、作り直さず間隔を延ばして合わせる（間隔の上限まで、2倍ずつ）
const STRETCH = 2;

const controlOf = (r: SimReport) => r.stop + r.move * 0.5;

// 強さを測り、目標に合うダメージの倍率を決める（必要なら印の時間を縮め、間隔を延ばす）
export function measure(code: string, cooldown: number, tier: number, seed = 1): Measure {
  let cd = cooldown;
  let m = measureAt(code, cd, tier, seed);
  while (!m.ok && "tooStrong" in m && cd < LIMITS.maxCooldown) {
    cd = Math.min(LIMITS.maxCooldown, Math.round(cd * STRETCH * 100) / 100);
    m = measureAt(code, cd, tier, seed);
  }
  return m.ok ? m : { ok: false, error: m.error, report: m.report };
}

function measureAt(code: string, cooldown: number, tier: number, seed: number): Measure | { ok: false; error: string; report?: SimReport; tooStrong: true } {
  const target = targetOf(tier);
  const first = runSim(code, cooldown, BASE_DAMAGE, seed);
  if ("error" in first) return { ok: false, error: first.error };
  const bad = problem(first);
  if (bad) return { ok: false, error: bad, report: first };

  const tooMuch = (r: SimReport) => controlOf(r) > CONTROL_CAP * CONTROL_SLACK || r.utility > target * OVERPOWER;
  let tame = 1;
  let base = first;
  if (tooMuch(first)) {
    const weakest = runSim(code, cooldown, BASE_DAMAGE, seed, TAME_MIN);
    if ("error" in weakest) return { ok: false, error: weakest.error };
    if (tooMuch(weakest)) {
      // 間隔を延ばせば収まることがある（measure で間隔を延ばして測り直す）
      return controlOf(weakest) > CONTROL_CAP * CONTROL_SLACK
        ? { ok: false, error: `敵を止める・動かす効果が強すぎる（${Math.round(controlOf(first))} / 上限 ${CONTROL_CAP}。時間・範囲・回数を減らす）`, report: first, tooStrong: true }
        : { ok: false, error: "敵を止める・遅くする・回復する効果が強すぎる（時間か範囲を減らす）", report: first, tooStrong: true };
    }
    // 合格する一番大きい倍率を対数の幅で二分探索する
    let lo = TAME_MIN, hi = 1;
    tame = TAME_MIN;
    base = weakest;
    for (let i = 0; i < TAME_STEPS; i++) {
      const t = Math.sqrt(lo * hi);
      const r = runSim(code, cooldown, BASE_DAMAGE, seed, t);
      if ("error" in r) return { ok: false, error: r.error };
      if (tooMuch(r)) hi = t;
      else { lo = t; tame = t; base = r; }
    }
    tame = round3(tame);
  }

  // ダメージのない武器（状態・回復だけ）は倍率が意味を持たない。弱い武器は弱いまま使う
  if (base.damage <= 0) return { ok: true, scale: 1, tame, cooldown, report: base };

  // 倒す速さで当たり方が変わる（倒した時の効果・敵の湧き）ので、ダメージは倍率にきっちり比例しない。
  // 倍率を対数の幅で二分探索して、目標の ±10% に入れる
  const total = (r: SimReport) => r.damage + r.utility;
  let lo = SCALE_RANGE.min, hi = SCALE_RANGE.max;
  let scale = clampScale((target - base.utility) / base.damage);
  let best: { scale: number; report: SimReport; miss: number } = { scale: 1, report: base, miss: Math.abs(total(base) - target) };
  for (let i = 0; i < SEARCH_STEPS; i++) {
    const r = runSim(code, cooldown, BASE_DAMAGE * scale, seed, tame);
    if ("error" in r) return { ok: false, error: r.error };
    const bad = problem(r);
    if (bad) return { ok: false, error: bad, report: r };
    const got = total(r);
    const miss = Math.abs(got - target);
    if (miss < best.miss) best = { scale, report: r, miss };
    if (miss <= target * 0.1) break;
    if (got < target) lo = scale;
    else hi = scale;
    if (hi / lo < 1.02) break;
    scale = Math.sqrt(lo * hi);
  }
  // 倍率を一番下げても目標を大きく超えるものは、倍率では弱められない（間隔を延ばして測り直す。弱すぎる側は弱いまま使う）
  if (best.scale <= SCALE_RANGE.min * 1.1 && total(best.report) > target * 1.3) {
    return { ok: false, error: "攻撃の量が多すぎる（数・範囲・頻度を減らす）", report: best.report, tooStrong: true };
  }
  return { ok: true, scale: round3(best.scale), tame, cooldown, report: best.report };
}

function problem(r: SimReport): string | null {
  // エラーが続いて止まったときは、作り直しに役立つ元のエラーを返す
  if (r.calls > 0 && r.errors > r.calls / 2) return `実行時エラー: ${r.lastError}`;
  if (r.broken) return r.lastError ? `${r.broken}（${r.lastError}）` : r.broken;
  if (r.damage <= 0 && r.utility <= 0) return "何も起きない（敵に当たらない・効果がない）";
  return null;
}

const clampScale = (v: number) => Math.min(SCALE_RANGE.max, Math.max(SCALE_RANGE.min, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;
