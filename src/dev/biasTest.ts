import { generateWeapon } from "../weapons/generator";
import type { GenerateResult, GeneratorDeps } from "../weapons/generator";

// 同じ意味の日本語・英語ペア。生成された武器の強さ（might）に言語による偏りがないかを見る。
export const BIAS_PAIRS: [ja: string, en: string][] = [
  ["炎の鞭", "fire whip"],
  ["氷の槍", "ice spear"],
  ["雷の剣", "thunder sword"],
  ["毒の霧", "poison mist"],
  ["聖なる光", "holy light"],
  ["回転するのこぎり", "spinning saw"],
  ["隕石", "meteor"],
  ["機関銃", "machine gun"],
  ["吹雪", "blizzard"],
  ["ブーメラン", "boomerang"],
];

export interface BiasRow {
  ja: string;
  en: string;
  jaResult: GenerateResult;
  enResult: GenerateResult;
}

export interface BiasSummary {
  pairs: number; // LLM で生成できたペア数
  failed: number; // どちらかが代わりの武器になったペア数
  keyMatch: number;
  retried: number; // 作り直しになった武器の数
  meanMightDiff: number; // 日本語 − 英語
  meanAbsMightDiff: number;
  biased: boolean; // might の平均差がしきい値を超えたら偏りありとみなす
}

// might は 1〜5 の整数。平均で 0.5 以上ずれたら偏りあり（強さの段階の 1/16、言葉の分の 1/8）
export const BIAS_THRESHOLD = 0.5;

export function summarizeBias(rows: BiasRow[]): BiasSummary {
  const ok = rows.filter((r) => r.jaResult.source === "llm" && r.enResult.source === "llm");
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const diff = ok.map((r) => r.jaResult.weapon.spec.might - r.enResult.weapon.spec.might);
  const meanMightDiff = mean(diff);
  return {
    pairs: ok.length,
    failed: rows.length - ok.length,
    keyMatch: ok.filter((r) => r.jaResult.weapon.spec.key === r.enResult.weapon.spec.key).length,
    retried: rows.reduce((n, r) => n + (r.jaResult.retried ? 1 : 0) + (r.enResult.retried ? 1 : 0), 0),
    meanMightDiff,
    meanAbsMightDiff: mean(diff.map(Math.abs)),
    biased: Math.abs(meanMightDiff) > BIAS_THRESHOLD,
  };
}

// キャッシュを使わず、LLM の素の出力で比べる（キー共有で強さが揃うのは別の仕組みのため）
export async function runBiasTest(
  deps: GeneratorDeps, onRow: (row: BiasRow, index: number) => void, signal?: AbortSignal,
): Promise<BiasRow[]> {
  const rows: BiasRow[] = [];
  for (const [ja, en] of BIAS_PAIRS) {
    if (signal?.aborted) break;
    const jaResult = await generateWeapon(ja, deps, { bypassCache: true, noRateLimit: true, signal });
    const enResult = await generateWeapon(en, deps, { bypassCache: true, noRateLimit: true, signal });
    const row = { ja, en, jaResult, enResult };
    rows.push(row);
    onRow(row, rows.length - 1);
  }
  return rows;
}
