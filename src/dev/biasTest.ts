import { powerOf, POWER_BUDGET } from "../weapons/balance";
import { generateWeapon } from "../weapons/generator";
import type { GenerateResult, GeneratorDeps } from "../weapons/generator";

// 同じ意味の日本語・英語ペア。生成された武器の強さに言語による偏りがないかを見る。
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
  failed: number; // どちらかが代替武器になったペア数
  keyMatch: number;
  archetypeMatch: number;
  meanRawDiff: number; // 日本語 − 英語（予算で縮める前）
  meanFinalDiff: number; // 日本語 − 英語（最終）
  meanAbsFinalDiff: number;
  biased: boolean; // 最終パワーの平均差が予算の5%を超えたら偏りありとみなす
}

export const BIAS_THRESHOLD = POWER_BUDGET * 0.05;

export function summarizeBias(rows: BiasRow[]): BiasSummary {
  const ok = rows.filter((r) => r.jaResult.source === "llm" && r.enResult.source === "llm");
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const raw = ok.map((r) => (r.jaResult.rawPower ?? 0) - (r.enResult.rawPower ?? 0));
  const fin = ok.map((r) => powerOf(r.jaResult.spec) - powerOf(r.enResult.spec));
  const meanFinalDiff = mean(fin);
  return {
    pairs: ok.length,
    failed: rows.length - ok.length,
    keyMatch: ok.filter((r) => r.jaResult.spec.key === r.enResult.spec.key).length,
    archetypeMatch: ok.filter((r) => r.jaResult.spec.archetype === r.enResult.spec.archetype).length,
    meanRawDiff: mean(raw),
    meanFinalDiff,
    meanAbsFinalDiff: mean(fin.map(Math.abs)),
    biased: Math.abs(meanFinalDiff) > BIAS_THRESHOLD,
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
