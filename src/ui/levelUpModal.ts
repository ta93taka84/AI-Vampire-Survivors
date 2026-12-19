import { INPUT_LIMIT, WEAPON_SLOTS } from "../config";
import { MAX_LEVEL } from "../weapons/runtime";
import { normalizeForCache } from "../weapons/mock";
import { normalizeInput, weightedLength } from "./inputLimit";
import type { GenStage } from "../weapons/generator";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let detachCurrent: (() => void) | null = null;

export type LevelUpChoice<R> = { kind: "new"; result: R } | { kind: "upgrade"; index: number };

export interface UpgradeOption { name: string; level: number; detail?: string }
// 持っている武器（同じ名前を入れたら強化になることを先に知らせるため）
export interface OwnedWeapon { name: string; maxed: boolean }

function upgradeButton(w: UpgradeOption, i: number, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  const next = w.level + 1 >= MAX_LEVEL ? "★覚醒" : `Lv${w.level + 1}`;
  b.textContent = `${i + 1}. ${w.name}  Lv${w.level} → ${next}`;
  if (w.detail) {
    const d = document.createElement("span");
    d.className = "detail";
    d.textContent = w.detail;
    b.append(d);
  }
  b.addEventListener("click", onClick);
  return b;
}

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
let openedAt = 0;

// レベルアップ画面：言葉から新しい武器を作るか、持っている武器を強化するかを選ぶ。
// upgrades が空なら強化の欄は出さない。生成中は「待たずに代替武器にする」で中断できる。
const STAGE_TEXT: Record<GenStage, string> = {
  asking: "Claude が武器を考えています…",
  retrying: "作り直しています（1回目が合わなかった）…",
  measuring: "強さを測っています…",
};

export function askLevelUp<R>(
  generate: (word: string, signal: AbortSignal, onStage: (stage: GenStage) => void) => Promise<R>,
  upgrades: UpgradeOption[],
  owned: OwnedWeapon[] = [],
  text?: { title: string; lead: string },
  prefetch?: (word: string) => void, // 入力が止まったら呼ぶ（保存済みの武器を先に読んでおき、Enter 後の待ちを減らす）
): Promise<LevelUpChoice<R>> {
  $("levelup-title").textContent = text?.title ?? "レベルアップ！";
  const free = WEAPON_SLOTS - owned.length;
  $("levelup-lead").textContent = text?.lead ?? (free > 0 ? `武器にしたい言葉を入力してください（新しい武器・空き枠 あと${free}）` : "武器にしたい言葉を入力してください");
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

  // 前の画面がまだ開いていれば（やり直しなど）受付を外す。前の待ちは解決しない（古い処理は進めない）
  detachCurrent?.();

  return new Promise((resolve) => {
    const ctl = new AbortController();
    let busy = false;
    let buttons: HTMLButtonElement[] = [];

    let prefetchTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(prefetchTimer);
      if (prefetch && normalizeInput(input.value)) prefetchTimer = setTimeout(() => prefetch(normalizeInput(input.value)), 250);
      const len = weightedLength(input.value);
      const over = len > INPUT_LIMIT.max;
      const left = INPUT_LIMIT.max - len;
      // 持っている武器と同じ名前なら、新しい武器ではなく強化になる
      const norm = normalizeForCache(input.value);
      const same = norm ? owned.find((w) => normalizeForCache(w.name) === norm) : undefined;
      // 重み付きの数値そのものは分かりにくいので、日本語で何文字入るかで出す
      count.textContent = over ? `長すぎます（約${Math.ceil(-left / INPUT_LIMIT.wideWeight)}文字オーバー）`
        : same?.maxed ? `「${same.name}」は最大レベルなので選べません`
        : same ? `持っている「${same.name}」の強化になります`
        : `あと約${Math.floor(left / INPUT_LIMIT.wideWeight)}文字（英字なら${Math.floor(left)}文字）`;
      count.parentElement!.classList.toggle("over", over || !!same?.maxed);
      submit.disabled = busy || over || !!same?.maxed || normalizeInput(input.value).length === 0;
      for (const b of buttons) b.disabled = busy;
    };

    // 受付をすべて外す（やり直しで前の画面が残ったときも、ここで外す）
    let detached = false;
    const detach = () => {
      if (detached) return;
      detached = true;
      clearTimeout(prefetchTimer);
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
      if (detachCurrent === detach) detachCurrent = null;
    };
    const close = (choice: LevelUpChoice<R>) => {
      if (detached) return; // 外されたあと（やり直し後）に前の生成が終わっても、新しい画面には触らない
      detach();
      resolve(choice);
    };

    const done = async () => {
      if (submit.disabled) return;
      busy = true;
      input.disabled = true;
      refresh();
      // 待ちの表示：いまの段階と経過秒数（文言が1つだけだと、止まっているのか分からない）
      let stage: GenStage = "asking";
      const started = performance.now();
      const show = () => {
        const sec = Math.floor((performance.now() - started) / 1000);
        status.textContent = `${STAGE_TEXT[stage]}${sec >= 2 ? `（${sec}秒）` : ""}`;
      };
      show();
      status.classList.remove("hidden");
      const tick = setInterval(show, 1000);
      // 数秒たっても終わらなければスキップを出す
      const skipTimer = setTimeout(() => skip.classList.remove("hidden"), 3000);
      const result = await generate(normalizeInput(input.value), ctl.signal, (s) => { stage = s; show(); });
      clearTimeout(skipTimer);
      clearInterval(tick);
      close({ kind: "new", result });
    };

    const chooseUpgrade = (index: number) => {
      if (!busy) close({ kind: "upgrade", index });
    };

    const onKey = (e: KeyboardEvent) => {
      // 移動キーを押したまま開いたとき、押しっぱなしの繰り返しが欄に入らないようにする
      if (e.repeat && e.key.length === 1) {
        e.preventDefault();
        return;
      }
      // 開いた直後（0.2秒）は、歩いている途中の移動キーを入れない
      if (performance.now() - openedAt < 200 && MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        return;
      }
      // IME 変換確定の Enter では送信しない
      // Safari は変換確定の Enter で isComposing が false のことがあるため keyCode 229 も除外する
      if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) void done();
    };
    // 数字キー 1〜6 で強化先を選べる（入力欄に文字があるときは数字として入力する）
    const onDigit = (e: KeyboardEvent) => {
      if (e.target === input && input.value !== "") return;
      // 武器ログ・日英テストが上に開いている間は、裏の入力画面を操作しない
      if (!$("log").classList.contains("hidden") || !$("bias").classList.contains("hidden")) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= upgrades.length) {
        e.preventDefault();
        chooseUpgrade(n - 1);
      }
    };
    const onSkip = () => ctl.abort();

    buttons = upgrades.map((w, i) => upgradeButton(w, i, () => chooseUpgrade(i)));
    upgradeList.replaceChildren(...buttons);
    upgradeSection.classList.toggle("hidden", upgrades.length === 0);
    // 武器はあるのに強化できるものがない（全部最大レベル）ときは、理由を出す
    const noUp = owned.length > 0 && upgrades.length === 0;
    status.textContent = noUp ? "持っている武器はすべて最大レベルです。新しい言葉で次の武器を作ってください" : "";
    status.classList.toggle("hidden", !noUp);

    input.value = "";
    input.addEventListener("input", refresh);
    input.addEventListener("keydown", onKey);
    submit.addEventListener("click", done);
    skip.addEventListener("click", onSkip);
    window.addEventListener("keydown", onDigit);
    detachCurrent = detach;
    refresh();
    modal.classList.remove("hidden");
    openedAt = performance.now();
    input.focus();
  });
}

// 武器枠が埋まっているときの強化先選択。選ばれた添字を返す。数字キー 1〜6 でも選べる。
export function askUpgrade(weapons: UpgradeOption[]): Promise<number> {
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
