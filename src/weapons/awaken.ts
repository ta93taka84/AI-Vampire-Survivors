import { AWAKEN_ADD_TARGET, buildAwakenPrompt } from "../llm/prompt";
import type { SampleFn } from "../llm/runtime";
import { forge } from "./balance";
import type { ReadyWeapon } from "./balance";
import { askClaude, LLM, takeRateSlot } from "./generator";
import type { FallbackReason } from "./generator";
import { fnv1a, hasJapanese, normalizeForCache } from "./mock";
import { DESCRIPTION_MAX, EFFECT_MAX, NAME_MAX, normalizeCode } from "./schema";
import type { WeaponSpec } from "./schema";
import { LIMITS } from "./script/api";
import type { WeaponStore } from "./store";

// 最大レベルに達した武器の「覚醒」。
// Claude がコードを進化させる（名前・説明・効果も）。強さは同じ段階で測り直し、ダメージの上乗せはゲーム側で固定する。

export const AWAKEN_BONUS = {
  damage: 1.25,
};

export interface Awakening {
  name: string;
  description: string;
  effect: string;
  code: string;
}

export interface AwakenResult {
  weapon: ReadyWeapon;
  awakening: Awakening;
  source: "llm" | "cache" | "mock" | "fallback";
  reason?: FallbackReason;
  error?: string;
}

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return s ? Array.from(s).slice(0, max).join("") : null;
};

// LLM の応答や DB の中身は信用せず検証する（コードは forge で確かめる）
export function validateAwakening(raw: unknown): Awakening | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const name = clean(r.name, NAME_MAX);
  const effect = clean(r.effect, EFFECT_MAX);
  // 応答を短くするため Claude は effect だけ返す。description がなければ effect で補う（古い保存データは両方ある）
  const description = clean(r.description, DESCRIPTION_MAX) ?? effect;
  if (!name || !description || !effect) return null;
  const code = normalizeCode(r.code);
  if (code === null || code.length > LIMITS.codeChars) return null;
  return { name, description, effect, code };
}

// 代わりの覚醒。コードはそのまま（ダメージの上乗せだけ）。同じ武器なら毎回同じ結果になる
export function fallbackAwakening(spec: WeaponSpec): Awakening {
  return hasJapanese(spec.name)
    ? { name: Array.from(`真・${spec.name}`).slice(0, NAME_MAX).join(""), description: `覚醒した${spec.name}。秘められた力が解き放たれた`, effect: spec.effect, code: spec.code }
    : { name: Array.from(`True ${spec.name}`).slice(0, NAME_MAX).join(""), description: `The awakened ${spec.name}, its hidden power unleashed`, effect: spec.effect, code: spec.code };
}

// 名前に文字が1つもない（絵文字・記号だけ）なら、代わりの覚醒の名前にする（作り直すと約10秒待たせるため）
export function withReadableName(a: Awakening, spec: WeaponSpec): Awakening {
  return /\p{L}/u.test(a.name) ? a : { ...a, name: fallbackAwakening(spec).name };
}

// 覚醒後の武器。同じ強さの段階で測り直す。通らなければ null
// コードが同じ（代わりの覚醒）なら測り直さず倍率をそのまま使う。
// 測っていない武器（最初の武器は倍率 1 で固定）は、元のコードを測った倍率との比を保つ（測り直すと急に何倍にもなるため）
export function applyAwakening(w: ReadyWeapon, a: Awakening): ReadyWeapon | null {
  const spec = { ...w.spec, name: a.name, description: a.description, effect: a.effect, code: a.code };
  if (a.code === w.spec.code) return { ...w, spec };
  const r = forge(spec, w.spec.tier);
  if (!r.ok) return null;
  if (w.report) return r.weapon;
  const base = forge(w.spec, w.spec.tier);
  return base.ok ? { ...r.weapon, scale: r.weapon.scale * (w.scale / base.weapon.scale) } : r.weapon;
}

// 代わりの覚醒は元のコードなので必ず通る（通らなければ元の武器の名前だけ変える）
function fallbackResult(w: ReadyWeapon, source: AwakenResult["source"], reason?: FallbackReason, error?: string): AwakenResult {
  const awakening = fallbackAwakening(w.spec);
  const weapon = applyAwakening(w, awakening) ?? { ...w, spec: { ...w.spec, name: awakening.name, description: awakening.description } };
  return { weapon, awakening, source, reason, error };
}

const cacheId = (spec: WeaponSpec) => `a${fnv1a(`${spec.key}|${normalizeForCache(spec.name)}`).toString(16)}`;

// どこで例外が出ても、代わりの覚醒を返す（画面が「覚醒しようとしている」のまま固まらないように）
export async function generateAwakening(
  w: ReadyWeapon, deps: { sample: SampleFn | null; store: WeaponStore }, signal?: AbortSignal,
): Promise<AwakenResult> {
  try {
    return await generateAwakeningCore(w, deps, signal);
  } catch (e) {
    console.error("[generateAwakening]", e);
    return fallbackResult(w, "fallback", "error", String(e));
  }
}

async function generateAwakeningCore(
  w: ReadyWeapon, deps: { sample: SampleFn | null; store: WeaponStore }, signal?: AbortSignal,
): Promise<AwakenResult> {
  const id = cacheId(w.spec);
  const saved = validateAwakening(await deps.store.getAwaken(id));
  const cached = saved && withReadableName(saved, w.spec);
  if (cached) {
    const weapon = applyAwakening(w, cached);
    if (weapon) return { weapon, awakening: cached, source: "cache" };
  }

  if (!deps.sample) return fallbackResult(w, "mock");

  let retry: { code: string; error: string } | undefined;
  const started = Date.now();
  const claudeMs: number[] = []; // Claude の応答にかかった時間（1回ごと）
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!takeRateSlot(Date.now())) return fallbackResult(w, "fallback", "rate_limited", retry?.error);
    const t0 = Date.now();
    const ans = await askClaude(deps.sample, buildAwakenPrompt(w.spec, retry), signal, attempt === 0);
    claudeMs.push(Date.now() - t0);
    if ("reason" in ans) {
      if (ans.reason === "invalid" && attempt === 0) {
        retry = { code: "", error: "応答が JSON として読めなかった。JSON オブジェクト1つだけを返す" };
        continue;
      }
      return fallbackResult(w, "fallback", ans.reason, retry?.error);
    }
    if ((ans.raw as Record<string, unknown> | null)?.inappropriate === true) return fallbackResult(w, "fallback", "inappropriate");
    // Claude は足すコード（add）だけ返す。元のコードの後ろにつないで1本にする（古い形の code 全体も受け付ける）
    const raw = ans.raw as Record<string, unknown> | null;
    const add = normalizeCode(raw?.add);
    const valid = validateAwakening(add !== null && raw ? { ...raw, code: `${w.spec.code}\n${add}` } : raw);
    const awakening = valid && withReadableName(valid, w.spec);
    if (!awakening) {
      const tooLong = add !== null && w.spec.code.length + add.length + 1 > LIMITS.codeChars;
      retry = tooLong
        ? { code: "", error: `足したコードが ${add.length} 文字で長すぎる（元と合わせて ${LIMITS.codeChars} 文字まで。目安 ${AWAKEN_ADD_TARGET} 文字）` }
        : { code: "", error: "JSON の項目が足りない・形が違う（name, effect, add が必要。add は空でない新しいコード）" };
      continue;
    }
    // 名前だけ変わってコードが元のまま（または空白だけの違い）なら、1回だけ作り直してもらう
    const squash = (c: string) => c.replace(/\s+/g, "");
    if (attempt === 0 && squash(awakening.code) === squash(w.spec.code)) {
      retry = { code: "", error: "コードが元と同じ。新しい動きを1つ足すコードを add に入れる" };
      continue;
    }
    const weapon = applyAwakening(w, awakening);
    if (!weapon) {
      const r = forge({ ...w.spec, code: awakening.code }, w.spec.tier);
      retry = { code: add ?? awakening.code, error: r.ok ? "不明" : r.error };
      continue;
    }
    await deps.store.setAwaken(id, {
      ...awakening, modelTier: LLM.modelTier, claudeMs, totalMs: Date.now() - started, retried: attempt === 1, createdAt: Date.now(),
    });
    return { weapon, awakening, source: "llm" };
  }
  return fallbackResult(w, "fallback", "invalid", retry?.error);
}
