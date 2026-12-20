import { buildWeaponPrompt, CODE_TARGET } from "../llm/prompt";
import type { SampleFn } from "../llm/runtime";
import { forge, tierOf } from "./balance";
import type { ReadyWeapon } from "./balance";
import { mockLuck, mockWeapon, normalizeForCache, prefersJapanese } from "./mock";
import { validateSpec } from "./schema";
import type { WeaponSpec } from "./schema";
import { LIMITS } from "./script/api";
import { STARTER } from "./script/library";
import type { WeaponStore } from "./store";

// 言葉 → 武器（Claude が書くコード）。
// LLM が使えるときは LLM、使えないとき（ローカル実行など）はモック。
// コードは箱で動かして試しの戦闘で測る。だめなら理由を添えて1回だけ作り直してもらい、それでもだめなら代わりの武器にする。

export const LLM = {
  modelTier: "quick" as const, // 速さ優先。品質を上げるなら "default"（実測して決める）
  timeoutMs: 30000, // コードを書く分、旧版（数値だけ）より長く待つ
  rateLimit: { max: 12, windowMs: 60000 }, // このページから1分あたり最大12回（作り直しも1回に数える）
};

export type WeaponSource = "llm" | "cache" | "mock" | "fallback";

export type FallbackReason =
  | "timeout" | "skipped" | "rate_limited" | "invalid" | "inappropriate" | "not_granted" | "error";

export interface GenerateResult {
  weapon: ReadyWeapon;
  source: WeaponSource;
  reason?: FallbackReason;
  sharedKey?: boolean; // 正規化キーが既存武器と一致し、その武器を使った
  retried?: boolean; // 1回目が不合格で作り直した
  error?: string; // 不合格の理由（代わりの武器になったとき・作り直したとき）
}

export interface GeneratorDeps {
  sample: SampleFn | null;
  store: WeaponStore;
  random?: () => number; // 運（0〜1）。テストで固定するため差し替え可能
}

export interface GenerateOptions {
  signal?: AbortSignal; // スキップボタン
  bypassCache?: boolean; // 偏りテスト用：キャッシュを読まず書かず、LLM の素の出力を見る（運は 0.5 に固定）
  noRateLimit?: boolean; // 偏りテスト用（ボタン操作での明示的な実行のみ）
  onStage?: (stage: GenStage) => void; // 待ちの表示用：いま何をしているか
}

export type GenStage = "asking" | "measuring" | "retrying";

// 画面を1回描かせてから重い処理に入る（試しの戦闘はスマホで約1秒かかり、その間「生成しています」の表示も止まるため）
export const yieldFrame = (): Promise<void> => new Promise((r) => {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(r, 0));
  else setTimeout(r, 0);
});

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

// 開始時から持っている武器。手書きで信用できるので測らず、倍率 1（旧版のマジックボルトと同じくらい）で使う
export function starterWeapon(): ReadyWeapon {
  return { spec: { ...STARTER, tier: 0 }, scale: 1 };
}

// 代わりの武器（手書きの基本武器から言葉で選ぶ）。不適切判定のときは入力をそのまま名前にしない
export function fallbackWeapon(input: string, hideName = false): ReadyWeapon {
  let spec: WeaponSpec = mockWeapon(input);
  if (hideName) {
    const ja = prefersJapanese(input);
    spec = {
      ...spec,
      name: ja ? "名もなき武器" : "Nameless Weapon",
      description: ja ? "言葉にならない力を宿した武器" : "A weapon of unspoken power",
    };
  }
  const tier = tierOf(spec.might, mockLuck(input));
  // 測定は実際の時間で打ち切るので、端末が重いと手書きの武器でも落ちることがある。1回だけ測り直す
  const r = forge(spec, tier);
  if (r.ok) return r.weapon;
  const again = forge(spec, tier);
  if (again.ok) return again.weapon;
  // それでもだめなら動きだけ最初の武器にし、名前と説明はプレイヤーの言葉のまま残す
  const s = starterWeapon();
  return { ...s, spec: { ...s.spec, key: spec.key, name: spec.name, description: spec.description } };
}

// Claude に1回聞く。失敗は理由の種類にして返す
export async function askClaude(
  sample: SampleFn, prompt: string, signal: AbortSignal | undefined, cache: boolean,
): Promise<{ raw: unknown } | { reason: FallbackReason }> {
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, LLM.timeoutMs);
  const onSkip = () => ctl.abort();
  signal?.addEventListener("abort", onSkip);
  if (signal?.aborted) ctl.abort(); // 待ち始める前にスキップされていた場合
  try {
    // 中断の合図（時間切れ・スキップ）に Claude 側が従わなくても、こちらで待つのをやめる（生成画面が閉じなくならないように）
    const aborted = new Promise<never>((_, reject) => {
      const stop = () => reject(Object.assign(new Error("cancelled"), { code: "cancelled" }));
      if (ctl.signal.aborted) stop();
      else ctl.signal.addEventListener("abort", stop, { once: true });
    });
    const raw = await Promise.race([
      Promise.resolve().then(() => sample.json(prompt, { modelTier: LLM.modelTier, signal: ctl.signal, ...(cache ? {} : { cache: false }) })),
      aborted,
    ]);
    return { raw };
  } catch (e) {
    const code = (e as { code?: string })?.code;
    const reason: FallbackReason =
      code === "cancelled" ? (timedOut ? "timeout" : "skipped")
      : code === "invalid_json" ? "invalid"
      : code === "rate_limited" ? "rate_limited"
      : code === "not_granted" || code === "sampling_disabled" ? "not_granted"
      : code === "refused" ? "inappropriate"
      : "error";
    return { reason };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onSkip);
  }
}

// 応答の項目名と型（中身は残さない。足りない項目を見分けるため）
export function describeFields(raw: unknown): string {
  if (typeof raw !== "object" || raw === null) return typeof raw;
  if (Array.isArray(raw)) return "array";
  return Object.entries(raw as Record<string, unknown>).slice(0, 20)
    .map(([k, v]) => `${k.slice(0, 24)}:${Array.isArray(v) ? "array" : typeof v === "string" ? `string${v.length}` : typeof v}`).join(",");
}

const isInappropriate = (raw: unknown) =>
  typeof raw === "object" && raw !== null && (raw as Record<string, unknown>).inappropriate === true;
const codeOf = (raw: unknown) => {
  const c = (raw as Record<string, unknown> | null)?.code;
  return typeof c === "string" ? c.slice(0, 4000) : "";
};

// どこで例外が出ても、代わりの武器を返す（画面が「生成しています」のまま固まらないように）
export async function generateWeapon(
  input: string, deps: GeneratorDeps, opts: GenerateOptions = {},
): Promise<GenerateResult> {
  try {
    return await generateWeaponCore(input, deps, opts);
  } catch (e) {
    console.error("[generateWeapon]", e);
    return { weapon: fallbackWeapon(input), source: "fallback", reason: "error", error: String(e) };
  }
}

// 測定は実際の時間で打ち切るので、端末が一時的に重いと落ちることがある。保存済みの武器は1回だけ測り直す
const forgeTwice = (spec: WeaponSpec, tier: number) => {
  const r = forge(spec, tier);
  return r.ok ? r : forge(spec, tier);
};

async function generateWeaponCore(
  input: string, deps: GeneratorDeps, opts: GenerateOptions,
): Promise<GenerateResult> {
  const norm = normalizeForCache(input);
  const started = Date.now();
  let keepSavedKey: string | null = null; // 保存済みの武器が測り直しで落ちたキー。作り直しても、このキーの共有の保存は上書きしない

  if (!opts.bypassCache) {
    const hit = await deps.store.getInput(norm);
    if (hit && hit.tier !== undefined) {
      const r = forgeTwice(hit, hit.tier);
      if (r.ok) return { weapon: r.weapon, source: "cache" };
      keepSavedKey = hit.key;
    }
  }

  if (!deps.sample) return { weapon: fallbackWeapon(input), source: "mock" };

  const slot = () => opts.noRateLimit || takeRateSlot(Date.now());
  if (!slot()) return { weapon: fallbackWeapon(input), source: "fallback", reason: "rate_limited" };

  // 1回ごとに何が起きたか（失敗したときだけ共有DBに残し、原因を後から調べる）
  const steps: Record<string, unknown>[] = [];
  const fail = (reason: FallbackReason, error?: string, retried?: boolean): GenerateResult => {
    if (reason !== "skipped" && !opts.bypassCache) {
      void Promise.resolve(deps.store.setFail?.({
        kind: "weapon", input: norm, reason, error: error ?? null, steps,
        modelTier: LLM.modelTier, totalMs: Date.now() - started, createdAt: Date.now(),
      })).catch(() => {});
    }
    return { weapon: fallbackWeapon(input, reason === "inappropriate"), source: "fallback", reason, error, retried };
  };

  // 運は1回だけ引く（作り直しのたびに引き直すと、運の悪い段階だけで落ちた武器が運で通るようになり、公平でない）
  const luck = opts.bypassCache ? 0.5 : (deps.random ?? Math.random)();
  let retry: { code: string; error: string } | undefined;
  const claudeMs: number[] = []; // Claude の応答にかかった時間（1回ごと）。モデルの段階を決める材料として保存する
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt === 1 && !slot()) return fail("rate_limited", retry?.error, true);
    opts.onStage?.(attempt === 0 ? "asking" : "retrying");
    const t0 = Date.now();
    const ans = await askClaude(deps.sample, buildWeaponPrompt(input, retry), opts.signal, !opts.bypassCache && attempt === 0);
    claudeMs.push(Date.now() - t0);
    const step: Record<string, unknown> = { ms: Date.now() - t0 };
    steps.push(step);
    if ("reason" in ans) {
      step.stage = "ask"; step.reason = ans.reason;
      // JSON として読めない応答は、項目欠けと同じく1回だけ作り直してもらう
      if (ans.reason === "invalid" && attempt === 0) {
        retry = { code: "", error: "応答が JSON として読めなかった。JSON オブジェクト1つだけを返す" };
        continue;
      }
      return fail(ans.reason, retry?.error, attempt === 1);
    }
    if (isInappropriate(ans.raw)) return fail("inappropriate");

    const parsed = validateSpec(ans.raw);
    if (!parsed) {
      step.stage = "parse"; step.fields = describeFields(ans.raw);
      // 理由は正確に伝える。長すぎるコードは送り返さない（作り直しの指示が膨らみ、また長いコードが返るため）
      const c = (ans.raw as Record<string, unknown> | null)?.code;
      retry = typeof c === "string" && c.length > LIMITS.codeChars
        ? { code: "", error: `コードが ${c.length} 文字で長すぎる（上限 ${LIMITS.codeChars} 文字、目安 ${CODE_TARGET} 文字）` }
        : { code: codeOf(ans.raw), error: "JSON の項目が足りない・形が違う（key, name, effect, cooldown, might, code が必要）" };
      continue;
    }

    // 同じ正規化キーの武器が既にあれば、そのコードと強さを使う（名前と説明は今回の言語のまま）
    if (!opts.bypassCache) {
      const known = await deps.store.getKey(parsed.key);
      if (known && known.tier !== undefined) {
        const r = forgeTwice({ ...known, key: parsed.key, name: parsed.name, description: parsed.description, effect: parsed.effect }, known.tier);
        if (!r.ok) keepSavedKey = parsed.key;
        if (r.ok) {
          await deps.store.setInput(norm, r.weapon.spec);
          return { weapon: r.weapon, source: "llm", sharedKey: true };
        }
      }
    }

    // 初めての武器だけ運を使い、言葉の分と半々で強さの段階を決める
    const tier = tierOf(parsed.might, luck);
    opts.onStage?.("measuring");
    await yieldFrame();
    const r = forge(parsed, tier);
    if (!r.ok) {
      step.stage = "forge"; step.error = r.error; step.codeChars = parsed.code.length; step.cooldown = parsed.cooldown; step.might = parsed.might; step.tier = tier;
      retry = { code: parsed.code, error: r.error };
      continue;
    }
    if (!opts.bypassCache) {
      if (parsed.key !== keepSavedKey) await deps.store.setKey(parsed.key, r.weapon.spec, {
        firstInput: norm, tier, might: parsed.might, luck, scale: r.weapon.scale, retried: attempt === 1,
        firstError: retry?.error ?? null, createdAt: Date.now(),
        modelTier: LLM.modelTier, claudeMs, totalMs: Date.now() - started,
      });
      await deps.store.setInput(norm, r.weapon.spec); // 言葉→武器の対応は新しい武器に付け替える
    }
    return { weapon: r.weapon, source: "llm", retried: attempt === 1, error: retry?.error };
  }
  return fail("invalid", retry?.error, true);
}
