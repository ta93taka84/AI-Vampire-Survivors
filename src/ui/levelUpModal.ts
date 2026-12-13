import { INPUT_LIMIT } from "../config";
import { normalizeInput, weightedLength } from "./inputLimit";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// レベルアップ時の言葉入力。確定した（正規化済みの）文字列を返す。
export function askWord(): Promise<string> {
  const modal = $("levelup");
  const input = $<HTMLInputElement>("levelup-input");
  const count = $("levelup-count");
  const submit = $<HTMLButtonElement>("levelup-submit");

  return new Promise((resolve) => {
    const refresh = () => {
      const len = weightedLength(input.value);
      const over = len > INPUT_LIMIT.max;
      count.textContent = `${len} / ${INPUT_LIMIT.max}`;
      count.parentElement!.classList.toggle("over", over);
      submit.disabled = over || normalizeInput(input.value).length === 0;
    };

    const done = () => {
      if (submit.disabled) return;
      input.removeEventListener("input", refresh);
      input.removeEventListener("keydown", onKey);
      submit.removeEventListener("click", done);
      modal.classList.add("hidden");
      input.blur();
      resolve(normalizeInput(input.value));
    };

    const onKey = (e: KeyboardEvent) => {
      // IME 変換確定の Enter では送信しない
      if (e.key === "Enter" && !e.isComposing) done();
    };

    input.value = "";
    input.addEventListener("input", refresh);
    input.addEventListener("keydown", onKey);
    submit.addEventListener("click", done);
    refresh();
    modal.classList.remove("hidden");
    input.focus();
  });
}

// 武器枠が埋まっているときの強化先選択。選ばれた添字を返す。数字キー 1〜6 でも選べる。
export function askUpgrade(weapons: { name: string; level: number }[]): Promise<number> {
  const modal = $("upgrade");
  const list = $("upgrade-list");

  return new Promise((resolve) => {
    const choose = (i: number) => {
      window.removeEventListener("keydown", onKey);
      modal.classList.add("hidden");
      resolve(i);
    };
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= weapons.length) choose(n - 1);
    };

    list.replaceChildren(
      ...weapons.map((w, i) => {
        const b = document.createElement("button");
        b.textContent = `${i + 1}. ${w.name}  Lv${w.level} → Lv${w.level + 1}`;
        b.addEventListener("click", () => choose(i));
        return b;
      }),
    );
    window.addEventListener("keydown", onKey);
    modal.classList.remove("hidden");
  });
}
