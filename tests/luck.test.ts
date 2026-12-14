import { beforeEach, describe, expect, it } from "vitest";
import type { SampleFn } from "../src/llm/runtime";
import { balance, balanceTo, POWER_BUDGET, POWER_FLOOR, powerOf, RAW_POWER_RANGE, rollPower } from "../src/weapons/balance";
import { generateWeapon, resetRateLimit } from "../src/weapons/generator";
import type { WeaponSpec } from "../src/weapons/schema";
import { MemoryStore } from "../src/weapons/store";

const base: WeaponSpec = {
  key: "fire_whip", name: "炎の鞭", description: "燃える鞭", archetype: "beam", element: "fire",
  damage: 20, cooldown: 1.5, count: 2, speed: 300, pierce: 0, area: 1.5, onHit: ["burn"],
};
const sampleOf = (spec: WeaponSpec): SampleFn => ({ async json<T>() { return { inappropriate: false, ...spec } as T; } });

beforeEach(() => resetRateLimit());

describe("言葉と運を半々で混ぜた強さ", () => {
  it("言葉の分と運の分を半々で下限〜上限に当てはめる", () => {
    const { low, high } = RAW_POWER_RANGE;
    expect(rollPower(low, 0)).toBeCloseTo(POWER_FLOOR, 6);
    expect(rollPower(high, 1)).toBeCloseTo(POWER_BUDGET, 6);
    expect(rollPower(low, 1)).toBeCloseTo((POWER_FLOOR + POWER_BUDGET) / 2, 6);
    expect(rollPower(high, 0)).toBeCloseTo((POWER_FLOOR + POWER_BUDGET) / 2, 6);
    // 実データの幅の外は端に寄せる
    expect(rollPower(0.5, 0)).toBeCloseTo(POWER_FLOOR, 6);
    expect(rollPower(3, 1)).toBeCloseTo(POWER_BUDGET, 6);
  });

  it("指定した強さに合わせ、もう一度 balance しても変わらない（キャッシュから読んでも同じ）", () => {
    for (const p of [1.2, 1.5, 1.9, 2.3, 2.6]) {
      const s = balanceTo(base, p);
      expect(powerOf(s)).toBeGreaterThanOrEqual(p - 0.02);
      expect(powerOf(s)).toBeLessThanOrEqual(p + 0.02);
      expect(balance(s)).toEqual(s);
    }
  });

  it("初めての武器は運で強さが変わる", async () => {
    const lucky = await generateWeapon("炎の鞭", { sample: sampleOf(base), store: new MemoryStore(), random: () => 1 });
    const unlucky = await generateWeapon("炎の鞭", { sample: sampleOf(base), store: new MemoryStore(), random: () => 0 });
    expect(powerOf(lucky.spec) - powerOf(unlucky.spec)).toBeCloseTo((POWER_BUDGET - POWER_FLOOR) / 2, 1);
  });

  it("一度決まった強さは固定（同じ言葉・同じキーは運を引き直さない）", async () => {
    const store = new MemoryStore();
    let n = 0;
    const random = () => [0.9, 0.1][n++ % 2];
    const a = await generateWeapon("炎の鞭", { sample: sampleOf(base), store, random });
    const b = await generateWeapon("fire whip", { sample: sampleOf({ ...base, name: "Fire Whip" }), store, random });
    const c = await generateWeapon("炎の鞭", { sample: sampleOf(base), store, random });
    expect(n).toBe(1);
    expect(powerOf(b.spec)).toBeCloseTo(powerOf(a.spec), 2);
    expect(c.spec).toEqual(a.spec);
  });

  it("日英テスト（キャッシュなし）には運を混ぜない", async () => {
    const r = await generateWeapon("炎の鞭", { sample: sampleOf(base), store: new MemoryStore(), random: () => 1 }, { bypassCache: true });
    expect(r.spec).toEqual(balance(base));
  });
});
