// 武器の強さ。Claude の書いたコードを試しの戦闘で測り、強さの段階（tier）に合うダメージの倍率を決める。
import { fnv1a } from "./mock";
import type { WeaponSpec } from "./schema";
import { measure, type SimReport } from "./script/sim";

// 強さの段階 = 言葉の分（might 1〜5 を 0〜1 に）と運の分（0〜1）の半々。
// 運は武器が初めて作られたときだけ引き、結果は共有DBに保存されて以後固定される。
export const WORD_WEIGHT = 0.5;
export function tierOf(might: number, luck: number): number {
  const word = Math.min(1, Math.max(0, (might - 1) / 4));
  const t = WORD_WEIGHT * word + (1 - WORD_WEIGHT) * Math.min(1, Math.max(0, luck));
  return Math.round(t * 1000) / 1000;
}

// 強さのランク（★1〜★5）。段階を5等分する
export const MAX_RANK = 5;
export function rankOf(tier: number): number {
  return Math.min(MAX_RANK, Math.max(1, 1 + Math.floor(tier * MAX_RANK)));
}

// 使える状態の武器：仕様と、測って決めたダメージの倍率
export interface ReadyWeapon {
  spec: WeaponSpec & { tier: number };
  scale: number;
  tame?: number; // 印の時間と回復の倍率（試しの戦闘で決める。無ければ 1）
  report?: SimReport; // 試しの戦闘の結果（手書きの最初の武器には無い）
}

export type ForgeResult = { ok: true; weapon: ReadyWeapon } | { ok: false; error: string };

// コードを箱に読み込み、試しの戦闘で測る。DB から読んだ武器も毎回ここを通す（中身は他の人も書けるため）
export function forge(spec: WeaponSpec, tier: number): ForgeResult {
  const m = measure(spec.code, spec.cooldown, tier, seedOf(spec));
  if (!m.ok) return { ok: false, error: m.error };
  return { ok: true, weapon: { spec: { ...spec, tier, cooldown: m.cooldown }, scale: m.scale, ...(m.tame < 1 ? { tame: m.tame } : {}), report: m.report } };
}

export const seedOf = (spec: WeaponSpec) => fnv1a(spec.key) | 0;
