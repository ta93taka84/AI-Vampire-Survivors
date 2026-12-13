import { INPUT_LIMIT } from "../config";

export function normalizeInput(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

// 言語ごとの情報量差を抑えるための重み付き長さ。
// U+0800 未満（ASCII・ラテン拡張・キリル等）は狭い文字、それ以上（CJK など）は広い文字として数える。
export function weightedLength(text: string): number {
  let total = 0;
  for (const ch of normalizeInput(text)) {
    const cp = ch.codePointAt(0)!;
    total += cp < 0x800 ? INPUT_LIMIT.narrowWeight : INPUT_LIMIT.wideWeight;
  }
  return total;
}
