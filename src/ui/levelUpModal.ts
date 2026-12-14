import { INPUT_LIMIT } from "../config";
import { normalizeInput, weightedLength } from "./inputLimit";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// レベルアップ時の言葉入力と武器生成。生成中は「待たずに代替武器にする」で中断できる。
export function askWordAndGenerate<R>(generate: (word: string, signal: AbortSignal) => Promise<R>): Promise<R> {
  const modal = $("levelup");
  const input = $<HTMLInputElement>("levelup-input");
  const count = $("levelup-count");
  const submit = $<HTMLButtonElement>("levelup-submit");
  const status = $("levelup-status");
  const skip = $<HTMLButtonElement>("levelup-skip");

  return new Promise((resolve) => {
    const ctl = new AbortController();
    let busy = false;

    const refresh = () => {
      const len = weightedLength(input.value);
      const over = len > INPUT_LIMIT.max;
      count.textContent = `${len} / ${INPUT_LIMIT.max}`;
      count.parentElement!.classList.toggle("over", over);
      submit.disabled = busy || over || normalizeInput(input.value).length === 0;
    };

    const done = async () => {
      if (submit.disabled) return;
      busy = true;
      input.disabled = true;
      refresh();
      status.textContent = "武器を生成しています…";
      status.classList.remove("hidden");
      // 数秒たっても終わらなければスキップを出す
      const skipTimer = setTimeout(() => skip.classList.remove("hidden"), 3000);

      const result = await generate(normalizeInput(input.value), ctl.signal);

      clearTimeout(skipTimer);
      input.removeEventListener("input", refresh);
      input.removeEventListener("keydown", onKey);
      submit.removeEventListener("click", done);
      skip.removeEventListener("click", onSkip);
      status.classList.add("hidden");
      skip.classList.add("hidden");
      input.disabled = false;
      modal.classList.add("hidden");
      input.blur();
      resolve(result);
    };

    const onKey = (e: KeyboardEvent) => {
      // IME 変換確定の Enter では送信しない
      // Safari は変換確定の Enter で isComposing が false のことがあるため keyCode 229 も除外する
      if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) void done();
    };
    const onSkip = () => ctl.abort();

    input.value = "";
    input.addEventListener("input", refresh);
    input.addEventListener("keydown", onKey);
    submit.addEventListener("click", done);
    skip.addEventListener("click", onSkip);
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
