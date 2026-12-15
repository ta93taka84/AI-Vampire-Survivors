// LLM（とモック）が返す武器 JSON のスキーマと検証。
// ここを通らないものはゲームに入れない。

export const ARCHETYPES = ["projectile", "orbit", "aura", "beam", "area"] as const;
export const ELEMENTS = ["fire", "ice", "thunder", "poison", "holy", "none"] as const;
// 効果。lifesteal（吸血）は命中で回復、regen（自動回復）は持っている間ずっと回復する（命中とは無関係）
export const ON_HIT = ["slow", "burn", "chain", "split", "knockback", "lifesteal", "regen"] as const;
export const STAT_KEYS = ["damage", "cooldown", "count", "speed", "pierce", "area"] as const;

export type Archetype = (typeof ARCHETYPES)[number];
export type Element = (typeof ELEMENTS)[number];
export type OnHit = (typeof ON_HIT)[number];
export type StatKey = (typeof STAT_KEYS)[number];

export interface WeaponSpec {
  key: string; // 意味を英語で表した正規化キー（例: fire_whip）
  name: string;
  description: string;
  archetype: Archetype;
  element: Element;
  damage: number;
  cooldown: number;
  count: number;
  speed: number;
  pierce: number;
  area: number;
  onHit: OnHit[];
}

export const NAME_MAX = 24;
export const DESCRIPTION_MAX = 80;
export const MAX_ON_HIT = 2;

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

const cleanText = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return s.length === 0 ? null : Array.from(s).slice(0, max).join("");
};

export function sanitizeKey(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
}

// 構造と型だけを検証する。数値の範囲はここでは見ない（balance.ts で必ず制限する）。
// 不正なら null を返す（呼び出し側で代替武器にする）。
export function validateSpec(raw: unknown): WeaponSpec | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;

  const name = cleanText(r.name, NAME_MAX);
  const description = cleanText(r.description, DESCRIPTION_MAX);
  const key = typeof r.key === "string" ? sanitizeKey(r.key) : "";
  if (!name || !description || !key) return null;
  if (!isOneOf(ARCHETYPES, r.archetype) || !isOneOf(ELEMENTS, r.element)) return null;

  const stats = {} as Record<StatKey, number>;
  for (const k of STAT_KEYS) {
    const v = r[k];
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    stats[k] = v;
  }

  if (!Array.isArray(r.onHit) || !r.onHit.every((e) => isOneOf(ON_HIT, e))) return null;
  const onHit = [...new Set(r.onHit as OnHit[])].slice(0, MAX_ON_HIT);

  return { key, name, description, archetype: r.archetype, element: r.element, ...stats, onHit };
}
