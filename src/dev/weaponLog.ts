import type { Db } from "../llm/runtime";
import { balance, powerOf } from "../weapons/balance";
import { validateSpec } from "../weapons/schema";
import type { Archetype, WeaponSpec } from "../weapons/schema";

// 共有DBに保存された武器（Claude が作った武器。代替・モックの武器は保存されない）の簡易ログ

export interface LogRow {
  key: string;
  firstInput: string;
  spec: WeaponSpec; // 現在のルール（下限・上限）を通した後
  rawPower?: number; // Claude の出力そのまま（範囲制限のみ）
  power: number; // 現在のルールでの強さ
  raised: boolean; // 下限まで引き上げられた
  createdAt?: number;
}

export interface LogSummary {
  count: number;
  min: number;
  mean: number;
  max: number;
  raised: number;
  byArchetype: Partial<Record<Archetype, number>>;
}

const LIMIT = 500;

export function toLogRow(id: string, data: Record<string, unknown>): LogRow | null {
  const parsed = validateSpec(data.spec);
  if (!parsed) return null;
  const spec = balance(parsed);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const rawPower = num(data.rawPower);
  const power = powerOf(spec);
  return {
    key: id,
    firstInput: typeof data.firstInput === "string" ? data.firstInput : "",
    spec,
    rawPower,
    power,
    raised: power > powerOf(parsed) + 1e-6,
    createdAt: num(data.createdAt),
  };
}

export function summarizeLog(rows: LogRow[]): LogSummary {
  const byArchetype: Partial<Record<Archetype, number>> = {};
  for (const r of rows) byArchetype[r.spec.archetype] = (byArchetype[r.spec.archetype] ?? 0) + 1;
  const ps = rows.map((r) => r.power);
  return {
    count: rows.length,
    min: ps.length ? Math.min(...ps) : 0,
    mean: ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0,
    max: ps.length ? Math.max(...ps) : 0,
    raised: rows.filter((r) => r.raised).length,
    byArchetype,
  };
}

export async function loadWeaponLog(db: Db): Promise<LogRow[]> {
  const snap = await db.collection("weapons").orderBy("createdAt", "desc").limit(LIMIT).get();
  const rows: LogRow[] = [];
  for (const d of snap.docs) {
    const row = toLogRow(d.id, d.data() ?? {});
    if (row) rows.push(row);
  }
  return rows;
}
