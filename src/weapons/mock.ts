import { normalizeInput } from "../ui/inputLimit";
import { sanitizeKey } from "./schema";
import type { WeaponSpec } from "./schema";
import { LIBRARY } from "./script/library";

// 入力文字列のハッシュから決定的に武器を作る。
// モックモードの生成器であり、LLM 失敗時の代わりの武器でもある（手書きの基本武器から選ぶ）。

export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const hasJapanese = (s: string) => /[぀-ヿ㐀-鿿]/.test(s);
// 名前・説明を日本語にするか。日本語を含む、またはどの言語の文字も含まない（絵文字・記号・数字のみ）とき
export const prefersJapanese = (s: string) => hasJapanese(s) || !/\p{L}/u.test(s);

export function normalizeForCache(input: string): string {
  return normalizeInput(input).toLowerCase();
}

// 運（0〜1）も入力から決める（モックでも当たり外れが出るように）
export function mockLuck(input: string): number {
  return (fnv1a(`luck|${normalizeForCache(input)}`) % 1000) / 999;
}

// 名前は入力そのまま、動きは基本武器から選ぶ
export function mockWeapon(input: string): WeaponSpec {
  const norm = normalizeForCache(input);
  const seed = fnv1a(norm);
  const base = LIBRARY[seed % LIBRARY.length];
  const name = normalizeInput(input) || base.name;
  const ja = prefersJapanese(name);
  return {
    key: sanitizeKey(norm) || `w_${seed.toString(16)}`,
    name: Array.from(name).length > 24 ? `${Array.from(name).slice(0, 23).join("")}…` : name,
    description: ja ? `「${name}」に宿った${base.name}の力` : `The power of ${base.key.replace(/_/g, " ")} within "${name}"`,
    effect: base.effect,
    color: base.color,
    glyph: base.glyph,
    cooldown: base.cooldown,
    might: base.might,
    code: base.code,
  };
}
