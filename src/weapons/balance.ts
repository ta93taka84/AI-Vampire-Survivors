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

export const POWER_BUDGET = 2.2;
export const ON_HIT_COST = 0.3;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// 値 → 強さ（0〜1）
function strengthOf(k: StatKey, v: number): number {
  const r = STAT_RANGES[k];
  const t = (clamp(v, r.min, r.max) - r.min) / (r.max - r.min);
  return r.inverse ? 1 - t : t;
}

// 強さ（0〜1）→ 値。丸めは常に弱い側に寄せて、予算を超えないようにする。
function valueOf(k: StatKey, t: number): number {
  const r = STAT_RANGES[k];
  const tt = r.inverse ? 1 - t : t;
  const v = r.min + tt * (r.max - r.min);
  const unit = r.int ? 1 : 100;
  const rounded = r.inverse ? Math.ceil(v * unit - 1e-9) / unit : Math.floor(v * unit + 1e-9) / unit;
  return clamp(rounded, r.min, r.max);
}

export function powerOf(spec: WeaponSpec): number {
  let p = spec.onHit.length * ON_HIT_COST;
  for (const k of USED_STATS[spec.archetype]) p += STAT_RANGES[k].weight * strengthOf(k, spec[k]);
  return p;
}

// 範囲に収め、予算を超えていたら比率を保ったまま縮める。LLM の出力は信用しない。
export function balance(spec: WeaponSpec): WeaponSpec {
  const used = new Set(USED_STATS[spec.archetype]);
  const t = {} as Record<StatKey, number>;
  for (const k of Object.keys(STAT_RANGES) as StatKey[]) t[k] = used.has(k) ? strengthOf(k, spec[k]) : 0;

  const available = Math.max(0, POWER_BUDGET - spec.onHit.length * ON_HIT_COST);
  let cost = 0;
  for (const k of used) cost += STAT_RANGES[k].weight * t[k];
  const scale = cost > available ? available / cost : 1;

  const out: WeaponSpec = { ...spec, onHit: [...spec.onHit] };
  for (const k of Object.keys(STAT_RANGES) as StatKey[]) out[k] = valueOf(k, t[k] * scale);
  return out;
}
