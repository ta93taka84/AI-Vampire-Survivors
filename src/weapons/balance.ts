import type { Archetype, StatKey, WeaponSpec } from "./schema";

// 各数値の許容範囲と、パワーポイントの重み。
// inverse: 小さいほど強い（cooldown）。int: 整数に丸める。
export const STAT_RANGES: Record<StatKey, { min: number; max: number; weight: number; inverse?: boolean; int?: boolean }> = {
  damage: { min: 3, max: 40, weight: 1.0 },
  cooldown: { min: 0.3, max: 4.0, weight: 1.0, inverse: true },
  count: { min: 1, max: 6, weight: 1.0, int: true },
  speed: { min: 100, max: 700, weight: 0.3 },
  pierce: { min: 0, max: 8, weight: 0.5, int: true },
  area: { min: 0.5, max: 3.0, weight: 0.7 },
};

// archetype ごとに意味を持つ数値。使わない数値は最弱値に固定し、予算を消費させない。
export const USED_STATS: Record<Archetype, StatKey[]> = {
  projectile: ["damage", "cooldown", "count", "speed", "pierce", "area"],
  orbit: ["damage", "cooldown", "count", "speed", "area"],
  aura: ["damage", "cooldown", "area"],
  beam: ["damage", "cooldown", "count", "area"],
  area: ["damage", "cooldown", "count", "area"],
};

export const POWER_BUDGET = 2.6;
// 下限。これより弱い武器だけ引き上げる（上限との間のばらつき＝当たり外れは残す）
export const POWER_FLOOR = 1.2;
export const ON_HIT_COST = 0.3;
const ROUNDING_MARGIN = 0.01; // 小数の丸め（弱い側）で下限を割らないための余裕

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// 値 → 強さ（0〜1）
function strengthOf(k: StatKey, v: number): number {
  const r = STAT_RANGES[k];
  const t = (clamp(v, r.min, r.max) - r.min) / (r.max - r.min);
  return r.inverse ? 1 - t : t;
}

// 強さ（0〜1）→ 値。丸めは常に弱い側に寄せて、予算を超えないようにする。
export function valueOf(k: StatKey, t: number): number {
  const r = STAT_RANGES[k];
  const tt = r.inverse ? 1 - t : t;
  const v = r.min + tt * (r.max - r.min);
  const unit = r.int ? 1 : 100;
  const rounded = r.inverse ? Math.ceil(v * unit - 1e-9) / unit : Math.floor(v * unit + 1e-9) / unit;
  return clamp(rounded, r.min, r.max);
}

// 強さのランク（★1〜★5）。下限〜上限を5等分する
export const MAX_RANK = 5;
export function rankOf(power: number): number {
  const r = 1 + Math.floor(((power - POWER_FLOOR) / (POWER_BUDGET - POWER_FLOOR)) * MAX_RANK);
  return Math.min(MAX_RANK, Math.max(1, r));
}

export function powerOf(spec: WeaponSpec): number {
  let p = spec.onHit.length * ON_HIT_COST;
  for (const k of USED_STATS[spec.archetype]) p += STAT_RANGES[k].weight * strengthOf(k, spec[k]);
  return p;
}

// 範囲に収め、予算を超えていたら比率を保ったまま縮める。下限より弱ければ比率を保ったまま引き上げる。
// LLM の出力は信用しない。
export function balance(spec: WeaponSpec): WeaponSpec {
  return fitPower(spec, POWER_FLOOR, POWER_BUDGET);
}

// 数値の比率を保ったまま、強さを指定の値にする（下限〜上限に収める）
export function balanceTo(spec: WeaponSpec, power: number): WeaponSpec {
  const p = Math.min(POWER_BUDGET, Math.max(POWER_FLOOR, power));
  // 丸めで指定値を割らないよう、わずかに上側の幅を持たせる
  return fitPower(spec, p, Math.min(POWER_BUDGET, p + 2 * ROUNDING_MARGIN));
}

// Claude の武器の強さ = 言葉の分（素の強さを実データの幅から 0〜1 に引き伸ばす）と運の分（0〜1）の半々。
// 運は武器が初めて作られたときだけ引き、結果は共有DBに保存されて以後固定される。
export const RAW_POWER_RANGE = { low: 1.3, high: 2.3 }; // Claude の素の強さの実データの幅（2026-12-14 日英テスト20件: 1.31〜2.27）
export const WORD_WEIGHT = 0.5;
export function rollPower(rawPower: number, luck: number): number {
  const { low, high } = RAW_POWER_RANGE;
  const word = Math.min(1, Math.max(0, (rawPower - low) / (high - low)));
  const t = WORD_WEIGHT * word + (1 - WORD_WEIGHT) * Math.min(1, Math.max(0, luck));
  return POWER_FLOOR + t * (POWER_BUDGET - POWER_FLOOR);
}

function fitPower(spec: WeaponSpec, floor: number, budget: number): WeaponSpec {
  const used = new Set(USED_STATS[spec.archetype]);
  const t = {} as Record<StatKey, number>;
  for (const k of Object.keys(STAT_RANGES) as StatKey[]) t[k] = used.has(k) ? strengthOf(k, spec[k]) : 0;

  const available = Math.max(0, budget - spec.onHit.length * ON_HIT_COST);
  let cost = 0;
  for (const k of used) cost += STAT_RANGES[k].weight * t[k];
  const target = floor - spec.onHit.length * ON_HIT_COST;
  if (cost > available) {
    for (const k of used) t[k] *= available / cost;
  } else if (cost < target) {
    raiseToFloor(t, used, target);
  }
  const roundedCost = [...used].reduce((sum, k) => sum + STAT_RANGES[k].weight * strengthOf(k, valueOf(k, t[k])), 0);
  if (roundedCost < target) {
    // 丸め（弱い側）で下限を割る。整数の数値（数・貫通）は丸めた値で固定し、残りの数値で不足分を補う（上限は超えない）
    const ints = [...used].filter((k) => STAT_RANGES[k].int);
    for (const k of ints) t[k] = strengthOf(k, valueOf(k, t[k]));
    const intCost = ints.reduce((sum, k) => sum + STAT_RANGES[k].weight * t[k], 0);
    const goal = Math.min(target + ROUNDING_MARGIN, available) - intCost;
    raiseToFloor(t, new Set([...used].filter((k) => !STAT_RANGES[k].int)), goal);
  }

  const out: WeaponSpec = { ...spec, onHit: [...spec.onHit] };
  for (const k of Object.keys(STAT_RANGES) as StatKey[]) out[k] = valueOf(k, t[k]);
  return out;
}

// 数値の強さを比率を保って引き上げる。最大（1）に達した数値は止め、残りで不足分を補う。
function raiseToFloor(t: Record<StatKey, number>, used: Set<StatKey>, target: number): void {
  const costOf = () => [...used].reduce((sum, k) => sum + STAT_RANGES[k].weight * t[k], 0);
  if (target <= 0) return;
  if (costOf() === 0) {
    const w = [...used].reduce((sum, k) => sum + STAT_RANGES[k].weight, 0);
    for (const k of used) t[k] = Math.min(1, target / w);
  }
  for (let i = 0; i < 8; i++) {
    const need = target - costOf();
    if (need <= 1e-9) return;
    let free = 0;
    for (const k of used) if (t[k] < 1) free += STAT_RANGES[k].weight * t[k];
    if (free <= 0) return;
    const s = (free + need) / free;
    for (const k of used) if (t[k] < 1) t[k] = Math.min(1, t[k] * s);
  }
}
