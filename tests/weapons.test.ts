import { describe, expect, it } from "vitest";
import { balance, MAX_RANK, ON_HIT_COST, POWER_BUDGET, POWER_FLOOR, powerOf, rankOf, STAT_RANGES, USED_STATS } from "../src/weapons/balance";
import { generateWeapon as gen } from "../src/weapons/generator";
import { MemoryStore } from "../src/weapons/store";
import { mockWeaponJson } from "../src/weapons/mock";
import { STAT_KEYS, validateSpec } from "../src/weapons/schema";
import type { WeaponSpec } from "../src/weapons/schema";

// LLM なし（モック）で生成する
const generateWeapon = async (w: string) => (await gen(w, { sample: null, store: new MemoryStore() })).spec;

const randomWord = (i: number) => `word-${i}-${(i * 7919).toString(36)}`;

describe("バランス制御", () => {
  it("どの入力でも数値は範囲内、パワーは下限以上・予算以下", async () => {
    for (let i = 0; i < 2000; i++) {
      const spec = await generateWeapon(randomWord(i));
      for (const k of STAT_KEYS) {
        expect(spec[k]).toBeGreaterThanOrEqual(STAT_RANGES[k].min);
        expect(spec[k]).toBeLessThanOrEqual(STAT_RANGES[k].max);
      }
      expect(powerOf(spec)).toBeLessThanOrEqual(POWER_BUDGET + 1e-6);
      expect(powerOf(spec)).toBeGreaterThanOrEqual(POWER_FLOOR - 1e-6);
    }
  });

  it("予算超過時は比率を保ったまま縮める", () => {
    const over: WeaponSpec = {
      key: "x", name: "x", description: "x", archetype: "aura", element: "none",
      damage: 9999, cooldown: 0, count: 99, speed: 9999, pierce: 99, area: 99, onHit: ["burn", "slow"],
    };
    const b = balance(over);
    // aura は damage / cooldown / area のみ使う。すべて最大なので縮めた後も強さは同じ比率
    const s = (k: "damage" | "area") => (b[k] - STAT_RANGES[k].min) / (STAT_RANGES[k].max - STAT_RANGES[k].min);
    expect(s("damage")).toBeCloseTo(s("area"), 1);
    expect(powerOf(b)).toBeCloseTo(POWER_BUDGET, 1);
    // 使わない数値は最弱に固定
    expect(b.count).toBe(STAT_RANGES.count.min);
    expect(b.pierce).toBe(STAT_RANGES.pierce.min);
  });

  it("onHit 効果の分だけ数値の予算が減る", () => {
    const base: WeaponSpec = {
      key: "x", name: "x", description: "x", archetype: "projectile", element: "none",
      damage: 99, cooldown: 0, count: 99, speed: 999, pierce: 99, area: 99, onHit: [],
    };
    const statPower = (s: WeaponSpec) => powerOf(s) - s.onHit.length * ON_HIT_COST;
    const none = balance(base);
    const two = balance({ ...base, onHit: ["chain", "split"] });
    expect(statPower(two)).toBeLessThan(statPower(none));
  });

  it("下限〜予算の間の武器はそのまま（強さのばらつきは残す）", () => {
    const mid: WeaponSpec = {
      key: "x", name: "x", description: "x", archetype: "beam", element: "ice",
      damage: 20, cooldown: 1.5, count: 2, speed: 100, pierce: 0, area: 1.5, onHit: ["slow"],
    };
    const b = balance(mid);
    for (const k of USED_STATS.beam) expect(b[k]).toBeCloseTo(mid[k], 1);
  });

  it("下限より弱い武器は比率を保ったまま下限まで引き上げる", () => {
    const weak: WeaponSpec = {
      key: "x", name: "x", description: "x", archetype: "aura", element: "none",
      damage: 5, cooldown: 3, count: 1, speed: 100, pierce: 0, area: 1, onHit: [],
    };
    const b = balance(weak);
    expect(powerOf(weak)).toBeLessThan(POWER_FLOOR);
    expect(powerOf(b)).toBeGreaterThanOrEqual(POWER_FLOOR);
    expect(powerOf(b)).toBeLessThan(POWER_FLOOR + 0.05);
    const s = (w: WeaponSpec, k: "damage" | "area") => (w[k] - STAT_RANGES[k].min) / (STAT_RANGES[k].max - STAT_RANGES[k].min);
    expect(s(b, "damage") / s(b, "area")).toBeCloseTo(s(weak, "damage") / s(weak, "area"), 1);
  });

  it("整数の数値が丸めで弱くなっても下限を割らない", () => {
    const weak: WeaponSpec = {
      key: "x", name: "x", description: "x", archetype: "beam", element: "ice",
      damage: 10, cooldown: 2, count: 2, speed: 100, pierce: 0, area: 1, onHit: ["slow"],
    };
    expect(powerOf(balance(weak))).toBeGreaterThanOrEqual(POWER_FLOOR);
  });
});

describe("強さのランク", () => {
  it("下限〜上限を5等分して★1〜★5", () => {
    const step = (POWER_BUDGET - POWER_FLOOR) / MAX_RANK;
    expect(rankOf(POWER_FLOOR)).toBe(1);
    expect(rankOf(POWER_FLOOR + step * 0.99)).toBe(1);
    expect(rankOf(POWER_FLOOR + step * 1.01)).toBe(2);
    expect(rankOf(POWER_FLOOR + step * 4.01)).toBe(5);
    expect(rankOf(POWER_BUDGET)).toBe(5);
  });

  it("範囲外の値も★1〜★5に収める", () => {
    expect(rankOf(0)).toBe(1);
    expect(rankOf(99)).toBe(5);
  });
});

describe("モック生成器", () => {
  it("同じ言葉は同じ武器（空白・大文字小文字・全角半角の違いは無視）", async () => {
    const a = await generateWeapon("Fire  Whip");
    const b = await generateWeapon(" fire whip ");
    const c = await generateWeapon("ＦＩＲＥ　ＷＨＩＰ");
    const strip = (s: WeaponSpec) => ({ ...s, name: "", description: "" });
    expect(strip(a)).toEqual(strip(b));
    expect(strip(a)).toEqual(strip(c));
    expect(a.key).toBe("fire_whip");
  });

  it("実行環境が変わっても結果が変わらない（固定値との照合）", async () => {
    // ブラウザ（Chromium）でも同じ値になることを確認済み
    expect(await generateWeapon("炎の鞭")).toEqual({
      key: "w_88a4ffc0", name: "炎の鞭", description: "「炎の鞭」から生まれた周回の武器",
      archetype: "orbit", element: "none",
      damage: 16.24, cooldown: 3.12, count: 3, speed: 418.45, pierce: 0, area: 0.69, onHit: ["chain"],
    });
  });

  it("違う言葉は（ほぼ）違う武器になる", async () => {
    const keys = new Set<string>();
    for (let i = 0; i < 50; i++) keys.add(JSON.stringify(await generateWeapon(randomWord(i))));
    expect(keys.size).toBe(50);
  });

  it("名前と説明は入力した言語", async () => {
    expect((await generateWeapon("炎の鞭")).description).toMatch(/炎の鞭/);
    expect((await generateWeapon("fire whip")).description).toMatch(/^A /);
  });

  it("漢字だけ・言語のない入力（絵文字など）は日本語", async () => {
    expect((await generateWeapon("拳")).description).toMatch(/「拳」から生まれた/);
    expect((await generateWeapon("🪓")).description).toMatch(/「🪓」から生まれた/);
  });
});

describe("スキーマ検証", () => {
  const valid = () => mockWeaponJson("test");

  it("正しい JSON は通る", () => {
    expect(validateSpec(valid())).not.toBeNull();
  });

  it.each([
    ["必須項目の欠落", (r: Record<string, unknown>) => delete r.damage],
    ["数値が文字列", (r: Record<string, unknown>) => (r.damage = "100")],
    ["数値が NaN", (r: Record<string, unknown>) => (r.cooldown = NaN)],
    ["未知の archetype", (r: Record<string, unknown>) => (r.archetype = "laser")],
    ["未知の element", (r: Record<string, unknown>) => (r.element = "dark")],
    ["未知の onHit", (r: Record<string, unknown>) => (r.onHit = ["instakill"])],
    ["空の名前", (r: Record<string, unknown>) => (r.name = "  ")],
  ])("%s は弾く", (_label, mutate) => {
    const r = valid();
    mutate(r);
    expect(validateSpec(r)).toBeNull();
  });

  it("onHit は重複を除き最大2つ、名前は長さを切り詰める", () => {
    const r = { ...valid(), onHit: ["burn", "burn", "slow", "chain"], name: "あ".repeat(100) };
    const s = validateSpec(r)!;
    expect(s.onHit).toEqual(["burn", "slow"]);
    expect(Array.from(s.name).length).toBe(24);
  });

  it("配列や null は弾く", () => {
    expect(validateSpec(null)).toBeNull();
    expect(validateSpec([])).toBeNull();
    expect(validateSpec("{}")).toBeNull();
  });
});
