import { beforeAll, describe, expect, it } from "vitest";
import { forge } from "../src/weapons/balance";
import { starterWeapon } from "../src/weapons/generator";
import { LIMITS, parseCommands } from "../src/weapons/script/api";
import { LIBRARY, STARTER } from "../src/weapons/script/library";
import { loadSandbox, ScriptBox } from "../src/weapons/script/sandbox";
import { measure, runSim, SCALE_RANGE, targetOf } from "../src/weapons/script/sim";
import type { SimReport } from "../src/weapons/script/sim";

beforeAll(async () => {
  await loadSandbox();
});

const box = (code: string) => {
  const b = ScriptBox.create(code, 1);
  if ("error" in b) throw new Error(b.error);
  return b;
};

describe("箱（QuickJS）", () => {
  it("ブラウザの機能には触れない", () => {
    const b = box(`weapon.fire = function (g) {
      var seen = [typeof window, typeof document, typeof fetch, typeof XMLHttpRequest, typeof WebAssembly, typeof setTimeout, typeof (0, eval)("this").window];
      g.fx({ kind: "text", x: 0, y: 0, text: seen.every(function (t) { return t === "undefined"; }) ? "ok" : "ng" });
    };`);
    const r = b.call("fire", { cap: 10, player: {}, enemies: [] });
    expect(r).toEqual({ ok: true, commands: [["fx", { kind: "text", x: 0, y: 0, text: "ok" }]] });
    b.dispose();
  });

  it("止まらないコードは時間切れで止め、箱はそのあとも使える", () => {
    const b = box(`var n = 0; weapon.fire = function (g) { n++; if (n === 1) { while (true) {} } g.heal(1); };`);
    const t0 = performance.now();
    const r1 = b.call("fire", { cap: 10, player: {}, enemies: [] });
    expect(r1.ok).toBe(false);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(b.call("fire", { cap: 10, player: {}, enemies: [] })).toEqual({ ok: true, commands: [["heal", 1]] });
    b.dispose();
  });

  it("メモリを使いすぎるコードは失敗する", () => {
    const b = box(`weapon.fire = function () { var a = []; for (var i = 0; i < 1e7; i++) a.push("xxxxxxxxxxxxxxxx" + i); };`);
    expect(b.call("fire", { cap: 10, player: {}, enemies: [] }).ok).toBe(false);
    b.dispose();
  });

  it("読み込めないコード・関数のないコード・長すぎるコードは理由を返す", () => {
    expect(ScriptBox.create("weapon.fire = function (", 1)).toHaveProperty("error");
    expect(ScriptBox.create("var x = 1;", 1)).toHaveProperty("error");
    expect(ScriptBox.create("x".repeat(LIMITS.codeChars + 1), 1)).toHaveProperty("error");
    expect(ScriptBox.create("while (true) {}", 1)).toHaveProperty("error");
  });

  it("1回に出せる命令の数には上限がある", () => {
    const b = box(`weapon.fire = function (g) { for (var i = 0; i < 1000; i++) g.heal(1); };`);
    const r = b.call("fire", { cap: LIMITS.commandsPerCall, player: {}, enemies: [] });
    expect(r.ok && (r.commands as unknown[]).length).toBe(LIMITS.commandsPerCall);
    b.dispose();
  });

  it("同じ種なら Math.random も同じ（試しの戦闘を毎回同じにするため）", () => {
    const roll = () => {
      const b = box(`weapon.fire = function (g) { g.heal(Math.random()); };`);
      const r = b.call("fire", { cap: 10, player: {}, enemies: [] });
      b.dispose();
      return r;
    };
    expect(roll()).toEqual(roll());
  });
});

describe("命令の検証", () => {
  it("数値は範囲に丸め、壊れた命令は捨てる", () => {
    const cmds = parseCommands([
      ["shot", { damage: 999, speed: -5, radius: 1e9, life: NaN, motion: "teleport", color: "red" }],
      ["burst", { radius: 50 }], // 場所がない
      ["mark", "id", { kind: "stop" }], // id が数でない
      ["heal", 1e9],
      ["nope", {}],
      "garbage",
      ["field", { damage: 3 }],
    ], 40);
    expect(cmds.map((c) => c.t)).toEqual(["shot", "heal", "field"]);
    const shot = cmds[0].t === "shot" ? cmds[0].c : null;
    expect(shot).toMatchObject({ damage: 5, speed: 0, radius: 60, life: 1.5, motion: "straight", color: undefined });
    expect(cmds[1]).toEqual({ t: "heal", n: LIMITS.healPerCall });
    expect(cmds[2].t === "field" && cmds[2].c.follow).toBe(true);
  });
});

describe("試しの戦闘と強さの合わせ込み", () => {
  const total = (r: SimReport) => r.damage + r.utility;

  it("基本武器はどの段階でも合格し、目標の強さに近づく（倍率の上限に当たったものを除く）", () => {
    for (const w of LIBRARY) {
      for (const tier of [0, 0.5, 1]) {
        const m = measure(w.code, w.cooldown, tier);
        expect(m.ok, `${w.name} ${tier} ${m.ok ? "" : m.error}`).toBe(true);
        if (!m.ok) continue;
        if (m.scale >= SCALE_RANGE.max) continue; // 祈りなど、ダメージの少ない支援の武器
        // 倒した時に弾ける武器などは倍率と強さが段差になるので、幅を持たせる
        expect(Math.abs(total(m.report) - targetOf(tier)) / targetOf(tier), `${w.name} ${tier}`).toBeLessThan(0.45);
      }
    }
  });

  it("同じコードなら毎回同じ倍率（決定的）", () => {
    const w = LIBRARY[0];
    const a = measure(w.code, w.cooldown, 0.4);
    const b = measure(w.code, w.cooldown, 0.4);
    expect(a.ok && b.ok && a.scale === b.scale && a.report.damage === b.report.damage).toBe(true);
  });

  it("段階が高いほど倍率が大きい", () => {
    for (const w of LIBRARY.slice(0, 4)) {
      const lo = measure(w.code, w.cooldown, 0);
      const hi = measure(w.code, w.cooldown, 1);
      expect(lo.ok && hi.ok && hi.scale > lo.scale, w.name).toBe(true);
    }
  });

  it("何も起きない武器・エラーばかりの武器は不合格", () => {
    expect(measure(`weapon.fire = function (g) {};`, 1, 0.5).ok).toBe(false);
    expect(measure(`weapon.fire = function (g) { g.shot({ x: 99999, y: 99999, angle: 0 }); };`, 1, 0.5).ok).toBe(false);
    const err = measure(`weapon.fire = function (g) { undefinedThing.go(); };`, 1, 0.5);
    expect(err.ok).toBe(false);
    expect(!err.ok && err.error).toMatch(/実行時エラー/);
  });

  it("敵を止めるだけの強すぎる武器は不合格（ダメージの倍率では弱められない）", () => {
    const code = `weapon.tick = function (g) { var es = g.enemies(8); for (var i = 0; i < es.length; i++) g.mark(es[i].id, { kind: "stop", name: "s", seconds: 5 }); g.field({ radius: 220, life: 0.2, damage: 0, mark: { kind: "stop", name: "s", seconds: 5 } }); };`;
    const m = measure(code, 1, 0);
    expect(m.ok).toBe(false);
    expect(!m.ok && m.error).toMatch(/強すぎる/);
  });

  it("止める効果が上限を少し超えた武器は、作り直さず印の時間を縮めて合格にする", () => {
    const code = `weapon.fire = function (g) { g.field({ radius: 140, life: 2, damage: 0.6, mark: { kind: "stop", name: "凍", seconds: 3 } }); };`;
    const m = measure(code, 1.2, 0.5);
    expect(m.ok, m.ok ? "" : m.error).toBe(true);
    expect(m.ok && m.tame).toBeLessThan(1);
    expect(m.ok && m.report.stop + m.report.move * 0.5).toBeLessThanOrEqual(132);
  });

  it("印を縮めきっても止めすぎる武器は、間隔を延ばして合格にする（作り直さない）", () => {
    const code = `weapon.fire = function (g) { var es = g.enemies(8); for (var i = 0; i < es.length; i++) g.line({ toward: es[i].id, length: 400, width: 10, damage: 1, mark: { kind: "stop", name: "縫", seconds: 3 } }); };`;
    const m = measure(code, 0.5, 0);
    expect(m.ok, m.ok ? "" : m.error).toBe(true);
    expect(m.ok && m.cooldown).toBeGreaterThan(0.5);
  });

  it("回復だけの武器も、効き目があれば倍率 1 で合格（弱いまま使う）", () => {
    const m = measure(`weapon.fire = function (g) { g.heal(2); };`, 1, 1);
    expect(m.ok && m.scale).toBe(1);
  });

  it("代償（HP を払う）は強さに足される", () => {
    const base = `weapon.fire = function (g) { var es = g.enemies(3); for (var i = 0; i < es.length; i++) g.shot({ toward: es[i].id, speed: 400, pierce: 2, damage: 1 }); };`;
    const paid = base.replace("weapon.fire = function (g) {", "weapon.fire = function (g) { g.pay(3);");
    const a = measure(base, 1, 0);
    const b = measure(paid, 1, 0);
    expect(a.ok && b.ok && b.scale > a.scale).toBe(true);
  });

  it("最初の武器は測らず倍率 1、箱には読み込める", () => {
    expect(starterWeapon().scale).toBe(1);
    const r = runSim(STARTER.code, STARTER.cooldown, 10);
    expect("error" in r).toBe(false);
    expect((r as SimReport).damage).toBeGreaterThan(0);
  });
});

describe("耐久（壊れたコードでもゲームは壊れない）", () => {
  const nasty = [
    `weapon.fire = function (g) { for (var i = 0; i < 9999; i++) g.shot({ motion: "still", life: 8, radius: 60 }); };`,
    `weapon.tick = function (g) { for (var i = 0; i < 9999; i++) g.fx({ kind: "spark", x: 0, y: 0 }); };`,
    `weapon.fire = function (g) { g.pay(1e9); g.heal(1e9); g.shot(null); g.shot(42); g.mark(null, null); g.line("x"); };`,
    `weapon.fire = function (g) { g.shot({ damage: 1, mark: { kind: "dot", power: 1e9, stacks: 1e9, seconds: 1e9 } }); };`,
    `weapon.hit = function (g, e) { g.burst({ x: e.x, y: e.y, radius: 160, damage: 5 }); }; weapon.fire = function (g) { g.field({ radius: 220, life: 10, damage: 5 }); };`,
    `var big = []; weapon.tick = function (g) { big.push(new Array(10000).join("x")); };`,
    `weapon.fire = function (g) { var t = Date.now(); while (Date.now() - t < 3) {} g.burst({ x: g.player.x, y: g.player.y, radius: 100, damage: 1 }); };`,
    `weapon.fire = function (g) { g.shot = null; Object.prototype.x = 1; JSON.stringify = function () { return "["; }; };`,
    `weapon.fire = function (g) { return g.enemies(-1).concat(g.enemies(1e9)).map(function (e) { g.mark(e.id, { kind: "push", power: 1 }); }); };`,
    `weapon.fire = function f(g) { f(g); };`,
  ];
  for (const [i, code] of nasty.entries()) {
    it(`壊れたコード ${i + 1}：例外を投げず、合格か不合格の理由を返す`, () => {
      const r = forge({ key: `k${i}`, name: "x", description: "x", effect: "x", color: "#ffffff", glyph: "", cooldown: 0.5, might: 3, code }, 0.5);
      expect(typeof r.ok).toBe("boolean");
      if (r.ok) {
        expect(r.weapon.scale).toBeGreaterThan(0);
        expect(r.weapon.scale).toBeLessThanOrEqual(SCALE_RANGE.max);
      } else expect(r.error.length).toBeGreaterThan(0);
    });
  }

  it("でたらめなコードでも例外を投げない", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const parts = ["g.shot({", "g.field({", "g.line({", "g.burst({", "g.mark(", "damage:", "radius:", "1e9", "-1", "NaN", "})", ")", ";", "{", "}", "weapon.fire = function (g) {", "weapon.tick = function (g) {", "e.id", "var e = g.enemies(3)[0];", "for(;;){}", "\"", "null"];
    for (let n = 0; n < 60; n++) {
      const code = Array.from({ length: 12 }, () => parts[Math.floor(rnd() * parts.length)]).join(" ");
      expect(() => forge({ key: "f", name: "x", description: "x", effect: "x", color: "#ffffff", glyph: "", cooldown: 0.5, might: 3, code }, 0.5)).not.toThrow();
    }
  });
});

describe("箱の安全（16回目）", () => {
  it("JSON や Object.prototype を書き換えても読み込みで例外にならない", async () => {
    await loadSandbox();
    for (const code of [
      `Object.prototype.toJSON = function () { return { x: 1 }; }; weapon.fire = function (g) { g.shot({}); };`,
      `JSON.stringify = function () { return "x"; }; weapon.fire = function (g) { g.shot({}); };`,
    ]) {
      const b = ScriptBox.create(code, 1);
      if (!("error" in b)) {
        expect(b.hooks.has("fire")).toBe(true);
        b.dispose();
      }
    }
  });
  it("途中から毎回エラーになる武器は止まる", async () => {
    await loadSandbox();
    const b = ScriptBox.create(`weapon.tick = function (g) { if (g.time > 1) throw new Error("x"); };`, 1);
    if ("error" in b) throw new Error(b.error);
    for (let i = 0; i < 60; i++) b.call("tick", { cap: 40, time: i / 10, player: {}, enemies: [] }, i * 100);
    expect(b.broken).toMatch(/エラーが続いて/);
    b.dispose();
  });
});

describe("箱の安全（16回目・重い再帰）", () => {
  it("再帰＋try/finally は10秒以内の2回目で止まり、長く固まらない", async () => {
    await loadSandbox();
    const b = ScriptBox.create(`function f(){ try{ f(); } finally { f(); } } weapon.fire = function (g) { g.shot({}); f(); };`, 1);
    if ("error" in b) throw new Error(b.error);
    const t0 = performance.now();
    b.call("fire", { cap: 40, player: {}, enemies: [] }, 0);
    expect(b.broken).toBeNull(); // 1回だけなら見逃す（端末の一時的な引っかかりのことがある）
    b.call("fire", { cap: 40, player: {}, enemies: [] }, 10);
    const ms = performance.now() - t0;
    expect(b.broken).toMatch(/長すぎる/);
    expect(ms).toBeLessThan(1500);
    b.dispose();
  });
});

describe("印の重ね（24回目）", () => {
  it("別の武器が同じ印を重ねても、強さと手柄は最初の武器のまま", async () => {
    const { applyMark } = await import("../src/game/marks");
    const a = {}, b = {};
    const e = { x: 0, y: 0, dead: false, boss: undefined, marks: [] as never[] } as never as Parameters<typeof applyMark>[0];
    applyMark(e, { kind: "dot", name: "朽ち", seconds: 2, power: 0.5, stacks: 1 } as never, 1, a, { x: 0, y: 0 });
    applyMark(e, { kind: "dot", name: "朽ち", seconds: 2, power: 0.5, stacks: 1 } as never, 6, b, { x: 0, y: 0 });
    expect(e.marks[0].dps).toBe(0.5);
    expect(e.marks[0].source).toBe(a);
    expect(e.marks[0].stacks).toBe(2);
  });
});
