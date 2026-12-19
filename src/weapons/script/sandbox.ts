// 武器スクリプトを動かす箱（QuickJS / WebAssembly）。
// 箱の中からは window・document・通信に触れられない。時間とメモリに上限を付ける。
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import type { QuickJSContext, QuickJSHandle, QuickJSRuntime, QuickJSWASMModule } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-singlefile-browser-release-sync";
import { LIMITS } from "./api";

let modulePromise: Promise<QuickJSWASMModule> | null = null;
let loaded: QuickJSWASMModule | null = null;

// 起動時に一度だけ読み込む（数十ミリ秒）
export function loadSandbox(): Promise<QuickJSWASMModule> {
  modulePromise ??= newQuickJSWASMModuleFromVariant(variant).then((m) => (loaded = m));
  return modulePromise;
}

// 箱の中で武器のコードより先に動かす部分。スクリプトに渡す g と、ゲームから呼ぶ入口 __run を作る。
// スクリプトがこれを壊しても、壊れるのはその武器の箱だけ（ゲーム側は返り値を必ず検証する）
const PRELUDE = `
"use strict";
var __seed = 0;
Math.random = function () {
  __seed = (__seed + 0x6d2b79f5) | 0;
  var t = Math.imul(__seed ^ (__seed >>> 15), 1 | __seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
var weapon = {};
var __s = null, __cmds = [], __cap = 0;
function __push(c) { if (__cmds.length < __cap) __cmds.push(c); }
var __g = Object.freeze({
  get player() { return __s.player; },
  get time() { return __s.time; },
  get level() { return __s.level; },
  get cooldown() { return __s.cooldown; },
  get awakened() { return __s.awakened; },
  get mine() { return __s.mine; },
  enemies: function (n) { var k = Math.floor(Number(n)); if (!(k >= 0)) k = ${LIMITS.enemiesVisible}; return __s.enemies.slice(0, Math.min(${LIMITS.enemiesVisible}, k)); },
  shot: function (o) { __push(["shot", o]); },
  field: function (o) { __push(["field", o]); },
  line: function (o) { __push(["line", o]); },
  burst: function (o) { __push(["burst", o]); },
  mark: function (id, o) { __push(["mark", id, o]); },
  heal: function (n) { __push(["heal", n]); },
  pay: function (n) { __push(["pay", n]); },
  fx: function (o) { __push(["fx", o]); },
});
function __run(hook, json) {
  __s = JSON.parse(json);
  __cmds = []; __cap = __s.cap;
  var fn = weapon[hook];
  if (typeof fn === "function") {
    if (hook === "hit" || hook === "kill") {
      for (var i = 0; i < __s.events.length && __cmds.length < __cap; i++) fn(__g, __s.events[i]);
    } else if (hook === "hurt") fn(__g, __s.amount);
    else fn(__g);
  }
  return JSON.stringify(__cmds);
}
`;

export const HOOKS = ["fire", "tick", "hit", "kill", "hurt"] as const;
export type Hook = (typeof HOOKS)[number];

export type RunResult = { ok: true; commands: unknown } | { ok: false; error: string };

// 武器1つぶんの箱
export class ScriptBox {
  private deadline = 0;
  private usedMs = 0; // この1秒で使った時間
  private windowStart = 0;
  private overSeconds = 0;
  private windowErrors = 0;
  private windowOk = 0;
  private errorSeconds = 0;
  private run: QuickJSHandle | null = null;
  totalMs = 0; // 試しの戦闘で速さを測るため
  calls = 0;
  broken: string | null = null; // 止めた理由
  private lastHardAt = -Infinity; // 前に1回の処理が長すぎた時刻

  private constructor(private rt: QuickJSRuntime, private vm: QuickJSContext, readonly hooks: Set<Hook>) {}

  // コードを読み込む。読めなければ理由を返す
  static create(code: string, seed: number): ScriptBox | { error: string } {
    if (!loaded) return { error: "箱がまだ読み込まれていない" };
    if (code.length > LIMITS.codeChars) return { error: `コードが長すぎる（${code.length} 文字）` };
    const rt = loaded.newRuntime();
    rt.setMemoryLimit(LIMITS.memoryBytes);
    rt.setMaxStackSize(LIMITS.stackBytes);
    const vm = rt.newContext();
    const box = new ScriptBox(rt, vm, new Set());
    rt.setInterruptHandler(() => performance.now() > box.deadline);
    const err = box.eval(PRELUDE + `\n__seed = ${seed | 0};\n`, LIMITS.loadMs)
      ?? box.eval(`(function (weapon) {\n${code}\n})(weapon);`, LIMITS.loadMs)
      ?? box.eval(`void 0`, LIMITS.loadMs);
    if (err) {
      box.dispose();
      return { error: err };
    }
    // 関数の有無はフックごとに typeof で調べる（箱の中の JSON や Object.prototype が書き換えられていても読めるように）
    try {
      for (const h of HOOKS) {
        const v = box.eval(`typeof weapon.${h} === "function" ? "y" : "n"`, LIMITS.loadMs, true);
        if (typeof v === "object" && v) {
          box.dispose();
          return { error: v.error };
        }
        if (v === "y") box.hooks.add(h);
      }
    } catch (e) {
      box.dispose();
      return { error: `読み込めない（${String(e).slice(0, 80)}）` };
    }
    if (box.hooks.size === 0) {
      box.dispose();
      return { error: "weapon.fire などの関数が1つもない" };
    }
    box.run = vm.getProp(vm.global, "__run");
    return box;
  }

  // 失敗したら理由の文字列、成功なら undefined（wantValue のときは値の文字列）
  private eval(code: string, ms: number, wantValue?: false): string | undefined;
  private eval(code: string, ms: number, wantValue: true): string | { error: string } | undefined;
  private eval(code: string, ms: number, wantValue = false) {
    this.deadline = performance.now() + ms;
    const r = this.vm.evalCode(code);
    if (r.error) {
      const e = errorText(this.vm.dump(r.error));
      r.error.dispose();
      return wantValue ? { error: e } : e;
    }
    const v = wantValue ? this.vm.dump(r.value) : undefined;
    r.value.dispose();
    return wantValue ? (typeof v === "string" ? v : undefined) : undefined;
  }

  // フック（fire・tick・hit・kill・hurt）を呼び、命令の並び（未検証）を返す
  call(hook: Hook, state: Record<string, unknown>, now = performance.now()): RunResult {
    if (this.broken) return { ok: false, error: this.broken };
    if (!this.run || !this.hooks.has(hook)) return { ok: true, commands: [] };
    if (now - this.windowStart >= 1000) {
      this.overSeconds = this.usedMs > LIMITS.budgetMsPerSec ? this.overSeconds + 1 : 0;
      // 呼ばれたのに全部エラーだった秒が続いたら、壊れたとして知らせる（途中から壊れる武器）
      this.errorSeconds = this.windowErrors > 0 && this.windowOk === 0 ? this.errorSeconds + 1 : this.windowOk > 0 ? 0 : this.errorSeconds;
      this.usedMs = 0;
      this.windowErrors = 0;
      this.windowOk = 0;
      this.windowStart = now;
      if (this.overSeconds >= LIMITS.overBudgetSeconds) this.broken = "処理が重すぎる";
      else if (this.errorSeconds >= LIMITS.errorSeconds) this.broken = "エラーが続いて動かない";
    }
    if (this.broken) return { ok: false, error: this.broken };
    const vm = this.vm;
    const h = vm.newString(hook);
    const j = vm.newString(JSON.stringify(state));
    const t0 = performance.now();
    this.deadline = t0 + LIMITS.callMs;
    const r = vm.callFunction(this.run, vm.undefined, h, j);
    const ms = performance.now() - t0;
    this.usedMs += ms;
    this.totalMs += ms;
    this.calls += 1;
    h.dispose();
    j.dispose();
    // 打ち切りが効くまで長くかかった（try/finally の深い再帰など）。画面が固まるので、10秒以内に2回なら止める
    // （1回だけなら、端末の一時的な引っかかりのことがあるので見逃す）
    if (ms > LIMITS.hardCallMs) {
      if (now - this.lastHardAt < LIMITS.hardWindowMs) this.broken = "1回の処理が長すぎる";
      this.lastHardAt = now;
    }
    if (r.error) {
      const e = errorText(vm.dump(r.error));
      r.error.dispose();
      this.windowErrors += 1;
      return { ok: false, error: e };
    }
    this.windowOk += 1;
    const out = vm.dump(r.value);
    r.value.dispose();
    if (typeof out !== "string" || out.length > LIMITS.outputChars) return { ok: false, error: "返り値が大きすぎる" };
    try {
      return { ok: true, commands: JSON.parse(out) };
    } catch {
      return { ok: false, error: "返り値が読めない" };
    }
  }

  dispose(): void {
    this.run?.dispose();
    this.run = null;
    try {
      this.vm.dispose();
      this.rt.dispose();
    } catch {
      // 後片付けの失敗はゲームを止めない
    }
  }
}

function errorText(e: unknown): string {
  if (typeof e === "object" && e !== null) {
    const o = e as { name?: unknown; message?: unknown };
    return `${String(o.name ?? "Error")}: ${String(o.message ?? "")}`.slice(0, 200);
  }
  return String(e).slice(0, 200);
}
