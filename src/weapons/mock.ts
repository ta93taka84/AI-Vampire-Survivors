import { normalizeInput } from "../ui/inputLimit";
import { ON_HIT_COST, POWER_BUDGET, POWER_FLOOR, STAT_RANGES, USED_STATS, valueOf } from "./balance";
import { ARCHETYPES, ELEMENTS, ON_HIT, sanitizeKey } from "./schema";
import type { Archetype, StatKey } from "./schema";

// 入力文字列のハッシュから決定的に武器 JSON を作る。
// モックモードの生成器であり、LLM 失敗時の代替武器でもある。

export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ARCHETYPE_JA: Record<Archetype, string> = {
  projectile: "飛び道具",
  orbit: "周回",
  aura: "オーラ",
  beam: "ビーム",
  area: "範囲",
};

export const hasJapanese = (s: string) => /[぀-ヿ㐀-鿿]/.test(s);
// 名前・説明を日本語にするか。日本語を含む、またはどの言語の文字も含まない（絵文字・記号・数字のみ）とき
export const prefersJapanese = (s: string) => hasJapanese(s) || !/\p{L}/u.test(s);

export function normalizeForCache(input: string): string {
  return normalizeInput(input).toLowerCase();
}

// 返り値は検証前の生 JSON。
// 強さは下限〜上限の間で入力ごとにばらつかせる（LLM の武器と同じく当たり外れが出るように）。
export function mockWeaponJson(input: string): Record<string, unknown> {
  const norm = normalizeForCache(input);
  const seed = fnv1a(norm);
  const rnd = mulberry32(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];

  const archetype = pick(ARCHETYPES);
  const element = pick(ELEMENTS);
  // sort に乱数比較関数を渡すと実行環境ごとに乱数の消費数が変わるため、Fisher–Yates で混ぜる
  const shuffled = [...ON_HIT];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const effects = shuffled.slice(0, Math.floor(rnd() * 3));
  const name = normalizeInput(input);
  const asciiKey = sanitizeKey(norm);

  return {
    key: asciiKey || `w_${seed.toString(16)}`,
    name,
    description: prefersJapanese(name)
      ? `「${name}」から生まれた${ARCHETYPE_JA[archetype]}の武器`
      : `A ${archetype} weapon born from "${name}"`,
    archetype,
    element,
    ...mockStats(archetype, effects.length, rnd),
    onHit: effects,
  };
}

const STAT_ORDER: StatKey[] = ["damage", "cooldown", "count", "speed", "pierce", "area"];

// 数値の比率はランダム、全体の強さは下限〜上限の一様分布
function mockStats(archetype: Archetype, effectCount: number, rnd: () => number): Record<StatKey, number> {
  const t = {} as Record<StatKey, number>;
  for (const k of STAT_ORDER) t[k] = 0.05 + rnd() * 0.95;
  const target = POWER_FLOOR + rnd() * (POWER_BUDGET - POWER_FLOOR) - effectCount * ON_HIT_COST;
  const cost = USED_STATS[archetype].reduce((sum, k) => sum + STAT_RANGES[k].weight * t[k], 0);
  const out = {} as Record<StatKey, number>;
  for (const k of STAT_ORDER) out[k] = valueOf(k, Math.min(1, t[k] * (target / cost)));
  return out;
}
