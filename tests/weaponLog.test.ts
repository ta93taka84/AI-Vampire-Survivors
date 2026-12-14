import { describe, expect, it } from "vitest";
import { summarizeLog, toLogRow } from "../src/dev/weaponLog";
import { POWER_FLOOR } from "../src/weapons/balance";

const spec = (o: Record<string, unknown>) => ({
  key: "x", name: "x", description: "x", archetype: "aura", element: "none",
  damage: 5, cooldown: 3, count: 1, speed: 100, pierce: 0, area: 1, onHit: [], ...o,
});

describe("武器ログ", () => {
  it("弱い武器は現在のルールで引き上げた強さを出し、引き上げ印を付ける", () => {
    const r = toLogRow("weak", { spec: spec({}), firstInput: "弱い", rawPower: 0.46, createdAt: 1 })!;
    expect(r.power).toBeGreaterThanOrEqual(POWER_FLOOR);
    expect(r.raised).toBe(true);
    expect(r.rawPower).toBe(0.46);
  });

  it("壊れたデータは無視する", () => {
    expect(toLogRow("bad", { spec: { damage: "x" } })).toBeNull();
    expect(toLogRow("none", {})).toBeNull();
  });

  it("件数・強さ・種類を集計する", () => {
    const rows = [
      toLogRow("a", { spec: spec({}) })!,
      toLogRow("b", { spec: spec({ archetype: "beam", damage: 20, cooldown: 1.5, count: 2, area: 1.5, onHit: ["slow"] }) })!,
    ];
    const s = summarizeLog(rows);
    expect(s.count).toBe(2);
    expect(s.raised).toBe(1);
    expect(s.byArchetype).toEqual({ aura: 1, beam: 1 });
    expect(s.min).toBeLessThanOrEqual(s.mean);
    expect(s.mean).toBeLessThanOrEqual(s.max);
  });
});
