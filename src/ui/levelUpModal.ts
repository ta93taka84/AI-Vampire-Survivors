import { INPUT_LIMIT } from "../config";
import { MAX_LEVEL } from "../weapons/runtime";
import { normalizeInput, weightedLength } from "./inputLimit";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export type LevelUpChoice<R> = { kind: "new"; result: R } | { kind: "upgrade"; index: number };

function upgradeButton(w: { name: string; level: number }, i: number, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  const next = w.level + 1 >= MAX_LEVEL ? "★覚醒" : `Lv${w.level + 1}`;
  b.textContent = `${i + 1}. ${w.name}  Lv${w.level} → ${next}`;
  b.addEventListener("click", onClick);
  return b;
}

// レベルアップ画面：言葉から新しい武器を作るか、持っている武器を強化するかを選ぶ。
// upgrades が空なら強化の欄は出さない。生成中は「待たずに代替武器にする」で中断できる。
export function askLevelUp<R>(
  generate: (word: string, signal: AbortSignal) => Promise<R>,
  upgrades: { name: string; level: number }[],
): Promise<LevelUpChoice<R>> {
  const modal = $("levelup");
  const input = $<HTMLInputElement>("levelup-input");
  const count = $("levelup-count");
  const submit = $<HTMLButtonElement>("levelup-submit");
  const status = $("levelup-status");
  const skip = $<HTMLButtonElement>("levelup-skip");
  const upgradeSection = $("levelup-upgrade-section");
  const upgradeList = $("levelup-upgrades");

  // 前の武器の通知がパネルの題名に重ならないよう消す
  $("toast").classList.add("hidden");

  return new Promise((resolve) => {
    const ctl = new AbortController();
    let busy = false;
    let buttons: HTMLButtonElement[] = [];

    const refresh = () => {
      const len = weightedLength(input.value);
      const over = len > INPUT_LIMIT.max;
      const left = INPUT_LIMIT.max - len;
      // 重み付きの数値そのものは分かりにくいので、日本語で何文字入るかで出す
      count.textContent = over ? "長すぎます" : `あと約${Math.floor(left / INPUT_LIMIT.wideWeight)}文字（英字なら${Math.floor(left)}文字）`;
      count.parentElement!.classList.toggle("over", over);
      submit.disabled = busy || over || normalizeInput(input.value).length === 0;
      for (const b of buttons) b.disabled = busy;
    };

    const close = (choice: LevelUpChoice<R>) => {
      input.removeEventListener("input", refresh);
      input.removeEventListener("keydown", onKey);
      submit.removeEventListener("click", done);
      skip.removeEventListener("click", onSkip);
      window.removeEventListener("keydown", onDigit);
      status.classList.add("hidden");
      skip.classList.add("hidden");
      upgradeSection.classList.add("hidden");
      input.disabled = false;
      modal.classList.add("hidden");
      input.blur();
      resolve(choice);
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
      close({ kind: "new", result });
    };

    const chooseUpgrade = (index: number) => {
      if (!busy) close({ kind: "upgrade", index });
    };

    const onKey = (e: KeyboardEvent) => {
      // IME 変換確定の Enter では送信しない
      // Safari は変換確定の Enter で isComposing が false のことがあるため keyCode 229 も除外する
      if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) void done();
    };
    // 入力欄の外では数字キー 1〜6 で強化先を選べる
    const onDigit = (e: KeyboardEvent) => {
      if (e.target === input) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= upgrades.length) chooseUpgrade(n - 1);
    };
    const onSkip = () => ctl.abort();

    buttons = upgrades.map((w, i) => upgradeButton(w, i, () => chooseUpgrade(i)));
    upgradeList.replaceChildren(...buttons);
    upgradeSection.classList.toggle("hidden", upgrades.length === 0);

    input.value = "";
    input.addEventListener("input", refresh);
    input.addEventListener("keydown", onKey);
    submit.addEventListener("click", done);
    skip.addEventListener("click", onSkip);
    window.addEventListener("keydown", onDigit);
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
      ...weapons.map((w, i) => upgradeButton(w, i, () => choose(i))),
    );
    window.addEventListener("keydown", onKey);
    modal.classList.remove("hidden");
  });
}
