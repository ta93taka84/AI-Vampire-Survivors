import { buildWeaponPrompt } from "../llm/prompt";
import type { SampleFn } from "../llm/runtime";
import { balance, balanceTo, powerOf, rollPower } from "./balance";
import { mockWeaponJson, normalizeForCache, prefersJapanese } from "./mock";
import { validateSpec } from "./schema";
import type { WeaponSpec } from "./schema";
import type { WeaponStore } from "./store";

// 言葉 → 武器。
// LLM が使えるときは LLM、使えないとき（ローカル実行など）はモック。
// LLM の失敗・タイムアウト・不適切判定・回数超過では、入力から決定的に作る代替武器を返す。

export const LLM = {
  modelTier: "quick" as const, // 速さ優先。品質を上げるなら "default"
  timeoutMs: 20000,
  rateLimit: { max: 12, windowMs: 60000 }, // このページから1分あたり最大12回
};

export type WeaponSource = "llm" | "cache" | "mock" | "fallback";

export type FallbackReason =
  | "timeout" | "skipped" | "rate_limited" | "invalid" | "inappropriate" | "not_granted" | "error";

export interface GenerateResult {
  spec: WeaponSpec;
  source: WeaponSource;
  reason?: FallbackReason;
  rawPower?: number; // 予算で縮める前の強さ（範囲制限のみ）。偏りテスト用
  sharedKey?: boolean; // 正規化キーが既存武器と一致し、その性能を使った
}

export interface GeneratorDeps {
  sample: SampleFn | null;
  store: WeaponStore;
  random?: () => number; // 運（0〜1）。テストで固定するため差し替え可能
}

export interface GenerateOptions {
  signal?: AbortSignal; // スキップボタン
  bypassCache?: boolean; // 偏りテスト用：キャッシュを読まず書かず、LLM の素の出力を見る
  noRateLimit?: boolean; // 偏りテスト用（ボタン操作での明示的な実行のみ）
}

const recentCalls: number[] = [];

export function takeRateSlot(now: number): boolean {
  while (recentCalls.length && now - recentCalls[0] > LLM.rateLimit.windowMs) recentCalls.shift();
  if (recentCalls.length >= LLM.rateLimit.max) return false;
  recentCalls.push(now);
  return true;
}

export function resetRateLimit(): void {
  recentCalls.length = 0;
}

// 代替武器。不適切判定のときは入力をそのまま名前にしない。
export function fallbackWeapon(input: string, hideName = false): WeaponSpec {
  const spec = validateSpec(mockWeaponJson(input)) ?? STARTER_WEAPON;
  if (!hideName) return balance(spec);
  const ja = prefersJapanese(input);
  return balance({
    ...spec,
    name: ja ? "名もなき武器" : "Nameless Weapon",
    description: ja ? "言葉にならない力を宿した武器" : "A weapon of unspoken power",
  });
}

export async function generateWeapon(
  input: string, deps: GeneratorDeps, opts: GenerateOptions = {},
): Promise<GenerateResult> {
  const norm = normalizeForCache(input);

  if (!opts.bypassCache) {
    const hit = await deps.store.getInput(norm);
    if (hit) return { spec: balance(hit), source: "cache" };
  }

  if (!deps.sample) return { spec: fallbackWeapon(input), source: "mock" };

  if (!opts.noRateLimit && !takeRateSlot(Date.now())) {
    return { spec: fallbackWeapon(input), source: "fallback", reason: "rate_limited" };
  }

  // タイムアウトとスキップのどちらでも中断する
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, LLM.timeoutMs);
  const onSkip = () => ctl.abort();
  opts.signal?.addEventListener("abort", onSkip);
  if (opts.signal?.aborted) ctl.abort(); // 待ち始める前にスキップされていた場合

  let raw: unknown;
  try {
    raw = await deps.sample.json(buildWeaponPrompt(input), {
      modelTier: LLM.modelTier,
      signal: ctl.signal,
      ...(opts.bypassCache ? { cache: false } : {}),
    });
  } catch (e) {
    const code = (e as { code?: string })?.code;
    const reason: FallbackReason =
      code === "cancelled" ? (timedOut ? "timeout" : "skipped")
      : code === "invalid_json" ? "invalid"
      : code === "rate_limited" ? "rate_limited"
      : code === "not_granted" || code === "sampling_disabled" ? "not_granted"
      : code === "refused" ? "inappropriate"
      : "error";
    return { spec: fallbackWeapon(input, reason === "inappropriate"), source: "fallback", reason };
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onSkip);
  }

  if (typeof raw === "object" && raw !== null && (raw as Record<string, unknown>).inappropriate === true) {
    return { spec: fallbackWeapon(input, true), source: "fallback", reason: "inappropriate" };
  }

  const parsed = validateSpec(raw);
  if (!parsed) return { spec: fallbackWeapon(input), source: "fallback", reason: "invalid" };

  const rawPower = powerOf(parsed);
  // 偏りテストは日英の比較なので、運を混ぜない
  if (opts.bypassCache) return { spec: balance(parsed), source: "llm", rawPower };

  // 同じ正規化キーの武器が既にあれば、その性能を使う（名前と説明は今回の言語のまま）
  let spec: WeaponSpec;
  let sharedKey = false;
  const known = await deps.store.getKey(parsed.key);
  if (known) {
    spec = balance({ ...known, key: parsed.key, name: parsed.name, description: parsed.description });
    sharedKey = true;
  } else {
    // 初めての武器だけ運を引き、言葉の分と半々で強さを決める
    const luck = (deps.random ?? Math.random)();
    spec = balanceTo(parsed, rollPower(rawPower, luck));
    await deps.store.setKey(spec.key, spec, {
      firstInput: norm, power: powerOf(spec), rawPower, luck, createdAt: Date.now(),
    });
  }
  await deps.store.setInput(norm, spec);
  return { spec, source: "llm", rawPower, sharedKey };
}

// 開始時から持っている武器
export const STARTER_WEAPON: WeaponSpec = balance({
  key: "magic_bolt",
  name: "マジックボルト",
  description: "一番近い敵に魔法の弾を撃つ",
  archetype: "projectile",
  element: "none",
  damage: 10,
  cooldown: 0.8,
  count: 1,
  speed: 420,
  pierce: 1,
  area: 1,
  onHit: [],
});
