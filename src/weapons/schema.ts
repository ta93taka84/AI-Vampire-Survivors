// LLM（とモック・共有DB）から来る武器データの形と検証（第2版：武器ごとに Claude が書くコード）。
// ここを通らないものはゲームに入れない。コードの中身は箱（script/sandbox.ts）と試しの戦闘（script/sim.ts）で確かめる。
import { LIMITS } from "./script/api";

export interface WeaponSpec {
  key: string; // 意味を英語で表した正規化キー（例: fire_whip）。同じキーの武器は同じコードと強さを使う
  name: string;
  description: string; // 雰囲気の説明
  effect: string; // 何が起きるかの説明（画面に出す）
  color: string; // "#rrggbb"
  glyph: string; // 武器の字（1〜2文字、空でもよい）
  cooldown: number; // fire の間隔（秒、レベル1）
  might: number; // 1〜5：言葉そのものの強さ（Claude の見立て）
  code: string; // 武器のコード（weapon.fire = function (g) {...} など）
  tier?: number; // 0〜1：強さの段階（言葉の分と運の分の半々）。生成時に決まり、共有DBに保存される
}

export const NAME_MAX = 24;
export const DESCRIPTION_MAX = 80;
export const EFFECT_MAX = 60;
export const GLYPH_MAX = 2;

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return s.length === 0 ? null : Array.from(s).slice(0, max).join("");
};
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
// 応答の形の小さな揺れは作り直さずに直す（作り直しは約10秒待たせる）：数字の文字列 "1.2" は数に
const num = (v: unknown): number | null => {
  if (fin(v)) return v;
  if (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return null;
};
// コード：行の配列はつなぎ、\`\`\`js … \`\`\` の囲みは外す。形が違えば null
export function normalizeCode(v: unknown): string | null {
  let c = typeof v === "string" ? v : Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join("\n") : null;
  if (c === null) return null;
  // 長すぎるものは正規表現の前に捨てる（共有DBに置かれた巨大な文字列で画面が固まらないように）
  if (c.length > LIMITS.codeChars + 64) return null;
  const t = c.trim();
  if (t.startsWith("```") && t.endsWith("```") && t.length >= 6) {
    const nl = t.indexOf("\n");
    if (nl > 0 && nl < t.length - 3) c = t.slice(nl + 1, t.length - 3).trim();
  }
  return c.trim() === "" ? null : c;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function sanitizeKey(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
}

// 形と型を検証し、数値は範囲に丸める。不正なら null（呼び出し側で代わりの武器にする）
export function validateSpec(raw: unknown): WeaponSpec | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const name = clean(r.name, NAME_MAX);
  const effect = clean(r.effect, EFFECT_MAX);
  // 応答を短くするため Claude は effect だけ返す。description がなければ effect で補う（古い保存データは両方ある）
  const description = clean(r.description, DESCRIPTION_MAX) ?? effect;
  const key = typeof r.key === "string" ? sanitizeKey(r.key) : "";
  if (!name || !description || !effect || !key) return null;
  const code = normalizeCode(r.code);
  if (code === null || code.length > LIMITS.codeChars) return null;
  const cooldown = num(r.cooldown);
  const might = num(r.might);
  if (cooldown === null || might === null) return null;
  const color = typeof r.color === "string" && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color.toLowerCase() : "#ffffff";
  const glyph = typeof r.glyph === "string" ? Array.from(r.glyph.replace(/\s/g, "")).slice(0, GLYPH_MAX).join("") : "";
  const spec: WeaponSpec = {
    key, name, description, effect, color, glyph,
    cooldown: Math.round(clamp(cooldown, LIMITS.minCooldown, LIMITS.maxCooldown) * 100) / 100,
    might: Math.round(clamp(might, 1, 5)),
    code,
  };
  if (fin(r.tier)) spec.tier = clamp(r.tier, 0, 1);
  return spec;
}
