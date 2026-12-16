import type { Db } from "../llm/runtime";
import { rankOf } from "../weapons/balance";
import { validateSpec } from "../weapons/schema";
import type { WeaponSpec } from "../weapons/schema";

// 共有DBに保存された武器（Claude が作った武器。代わり・モックの武器は保存されない）の簡易ログ（第2版）

export interface LogRow {
  key: string;
  firstInput: string;
  spec: WeaponSpec;
  tier: number;
  might: number;
  scale?: number; // 保存したときに測った倍率（参考。ゲームでは読むたびに測り直す）
  retried: boolean; // 1回目が不合格で作り直した
  firstError?: string;
  createdAt?: number;
}

export interface LogSummary {
  count: number;
  retried: number;
  byRank: Record<number, number>;
  byMight: Record<number, number>;
  meanCodeChars: number;
}

const LIMIT = 500;

export function toLogRow(id: string, data: Record<string, unknown>): LogRow | null {
  const spec = validateSpec(data.spec);
  if (!spec || spec.tier === undefined) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  return {
    key: id,
    firstInput: typeof data.firstInput === "string" ? data.firstInput : "",
    spec,
    tier: spec.tier,
    might: spec.might,
    scale: num(data.scale),
    retried: data.retried === true,
    firstError: typeof data.firstError === "string" ? data.firstError : undefined,
    createdAt: num(data.createdAt),
  };
}

export function summarizeLog(rows: LogRow[]): LogSummary {
  const byRank: Record<number, number> = {};
  const byMight: Record<number, number> = {};
  for (const r of rows) {
    const k = rankOf(r.tier);
    byRank[k] = (byRank[k] ?? 0) + 1;
    byMight[r.might] = (byMight[r.might] ?? 0) + 1;
  }
  return {
    count: rows.length,
    retried: rows.filter((r) => r.retried).length,
    byRank,
    byMight,
    meanCodeChars: rows.length ? rows.reduce((s, r) => s + r.spec.code.length, 0) / rows.length : 0,
  };
}

export async function loadWeaponLog(db: Db): Promise<LogRow[]> {
  const snap = await db.collection("weapons2").orderBy("createdAt", "desc").limit(LIMIT).get();
  const rows: LogRow[] = [];
  for (const d of snap.docs) {
    const row = toLogRow(d.id, d.data() ?? {});
    if (row) rows.push(row);
  }
  return rows;
}
