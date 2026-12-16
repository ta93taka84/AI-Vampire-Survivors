import { describe, expect, it } from "vitest";
import { summarizeLog, toLogRow } from "../src/dev/weaponLog";

const spec = (o: Record<string, unknown> = {}) => ({
  key: "x", name: "x", description: "x", effect: "x", color: "#ffffff", glyph: "", cooldown: 1, might: 3,
  code: "weapon.fire = function (g) {};", tier: 0.5, ...o,
});

describe("武器ログ", () => {
  it("保存された内容を読み、作り直しの印と理由を出す", () => {
    const r = toLogRow("a", { spec: spec(), firstInput: "炎", scale: 1.2, retried: true, firstError: "何も起きない", createdAt: 1 })!;
    expect(r).toMatchObject({ firstInput: "炎", tier: 0.5, might: 3, scale: 1.2, retried: true, firstError: "何も起きない" });
  });

  it("壊れたデータ・段階の無いデータ（旧版）は無視する", () => {
    expect(toLogRow("bad", { spec: { code: 1 } })).toBeNull();
    expect(toLogRow("old", { spec: spec({ tier: undefined }) })).toBeNull();
    expect(toLogRow("none", {})).toBeNull();
  });

  it("件数・作り直し・ランク・言葉の強さを集計する", () => {
    const rows = [
      toLogRow("a", { spec: spec({ tier: 0.1, might: 1 }) })!,
      toLogRow("b", { spec: spec({ tier: 0.95, might: 5 }), retried: true })!,
    ];
    const s = summarizeLog(rows);
    expect(s.count).toBe(2);
    expect(s.retried).toBe(1);
    expect(s.byRank).toEqual({ 1: 1, 5: 1 });
    expect(s.byMight).toEqual({ 1: 1, 5: 1 });
  });
});
