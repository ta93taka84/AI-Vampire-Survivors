import { MAX_RANK } from "../weapons/balance";
import { MAX_LEVEL } from "../weapons/runtime";
import type { LevelStats } from "../weapons/runtime";
import type { WeaponSpec } from "../weapons/schema";

const $ = (id: string) => document.getElementById(id)!;

export interface HudState {
  hp: number;
  maxHp: number;
  elapsed: number;
  runSeconds: number;
  level: number;
  xp: number;
  xpToNext: number;
  weapons: { name: string; level: number }[];
  boss: { name: string; hp: number; maxHp: number } | null;
  payFloor: number; // 武器の代償を払わない HP の割合（0〜1）
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

let lastWeaponsKey = "";

// 値が変わったときだけ書く（毎フレーム書くと画面の配置計算が毎回起きる。2026-12-19 の測定で ×4 の端末で約0.7ms/フレーム）
const last = new Map<string, string>();
function put(id: string, kind: "text" | "width" | "left", v: string): void {
  const k = `${id}:${kind}`;
  if (last.get(k) === v) return;
  last.set(k, v);
  const el = id === ".hp-floor" ? (document.querySelector(id) as HTMLElement) : $(id);
  if (kind === "text") el.textContent = v;
  else if (kind === "width") el.style.width = v;
  else el.style.left = v;
}
const pct = (v: number) => `${(Math.round(v * 1000) / 10)}%`; // 0.1% 刻み（細かすぎる変化で書き直さない）

export function updateHud(s: HudState): void {
  put("hp-bar", "width", pct(Math.max(0, s.hp) / s.maxHp));
  put(".hp-floor", "left", pct(s.payFloor));
  // HP が少ないときは色だけに頼らず、字でも知らせる
  put("hp-text", "text", `${s.hp / s.maxHp < 0.3 ? "⚠ " : ""}HP ${Math.ceil(Math.max(0, s.hp))} / ${s.maxHp}`);
  // HP が少ないときは、バーを点滅させ画面の縁を赤くする
  const low = s.hp / s.maxHp < 0.3;
  $("hp-bar").parentElement!.classList.toggle("low", low);
  $("vignette").classList.toggle("danger", low);
  put("time", "text", `${formatTime(s.elapsed)} / ${formatTime(s.runSeconds)}`);
  put("level", "text", `Lv ${s.level}`);
  put("xp-bar", "width", pct(Math.min(1, s.xp / s.xpToNext)));

  // ボスがいる間だけ、名前と HP バーを出す
  const boss = $("boss");
  boss.hidden = !s.boss;
  if (s.boss) {
    put("boss-name", "text", s.boss.name);
    put("boss-bar", "width", pct(Math.max(0, s.boss.hp) / s.boss.maxHp));
  }

  // 武器一覧は変化したときだけ書き換える
  const key = s.weapons.map((w) => `${w.name}:${w.level}`).join("|");
  if (key !== lastWeaponsKey) {
    lastWeaponsKey = key;
    const ul = $("weapons");
    ul.replaceChildren(
      ...s.weapons.map((w) => {
        const li = document.createElement("li");
        li.textContent = `${w.name}  Lv${w.level}/${MAX_LEVEL}`;
        return li;
      }),
    );
  }
}

export interface WeaponStat {
  name: string;
  rank: number;
  level: number;
  damage: number;
  kills: number;
}

// 強さの欄。小さい画面では CSS で「★4」の短い表記に切り替える
function rankCell(rank: number): HTMLTableCellElement {
  const c = document.createElement("td");
  c.className = `rank-${rank}`;
  const long = document.createElement("span");
  long.className = "rank-long";
  long.textContent = rankStars(rank);
  const short = document.createElement("span");
  short.className = "rank-short";
  short.textContent = `★${rank}`;
  c.append(long, short);
  return c;
}

export function showResult(cleared: boolean, lines: string[], weapons: WeaponStat[], onRetry: () => void): void {
  // 遊んでいる間の通知・案内は結果の上に残さない
  clearTimeout(toastTimer);
  clearTimeout(hintTimer);
  $("toast").classList.add("hidden");
  document.getElementById("hint")?.classList.add("hidden");
  $("result-title").textContent = cleared ? "クリア！" : "ゲームオーバー";
  const detail = $("result-detail");
  detail.replaceChildren(...lines.map((t, i) => {
    const d = document.createElement("div");
    d.textContent = t;
    if (i === 0) d.className = "lead";
    return d;
  }));
  const total = weapons.reduce((s, w) => s + w.damage, 0) || 1;
  // 武器ごとの成績（与ダメージの多い順）
  const rows = [...weapons].sort((a, b) => b.damage - a.damage).map((w) => {
    const tr = document.createElement("tr");
    const td = (text: string, cls = "") => {
      const c = document.createElement("td");
      c.textContent = text;
      if (cls) c.className = cls;
      return c;
    };
    tr.append(
      td(`${w.name} Lv${w.level}`),
      rankCell(w.rank),
      td(Math.round(w.damage).toLocaleString("ja-JP"), "num"),
      td(`${Math.round((w.damage / total) * 100)}%`, "num"),
      td(String(w.kills), "num"),
    );
    return tr;
  });
  $("result-weapons").querySelector("tbody")!.replaceChildren(...rows);
  const modal = $("result");
  modal.classList.remove("hidden");
  $("result-title").focus(); // 読み上げで結果が伝わるように（ボタンではないので Enter の連打で消えない）

  let done = false;
  let keyTimer = 0;
  const retry = () => {
    if (done) return; // 一度だけ
    done = true;
    clearTimeout(keyTimer); // 600ms 以内に押したとき、後から R の受付が付いて残らないように
    window.removeEventListener("keydown", onKey);
    $("result-retry").removeEventListener("click", retry);
    modal.classList.add("hidden");
    onRetry();
  };
  // 直前の Enter 連打で結果を見ないまま消えないよう、R だけ・少し待ってから受け付ける
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "r" || e.key === "R") retry();
  };
  keyTimer = window.setTimeout(() => window.addEventListener("keydown", onKey), 600);
  $("result-retry").addEventListener("click", retry);
}

let toastTimer = 0;

export const rankStars = (rank: number) => "★".repeat(rank) + "☆".repeat(MAX_RANK - rank);

// 生成・強化された武器の内容を数秒表示する
export function showWeaponToast(spec: WeaponSpec, rank: number, damage: number, label: string, paysHp = false): void {
  const el = $("toast");
  const rankEl = document.createElement("div");
  rankEl.className = `rank rank-${rank}`;
  rankEl.textContent = rank === MAX_RANK ? `${rankStars(rank)} 大当たり！（言葉と運で最高の強さ）` : `${rankStars(rank)} 強さ（言葉と運で決まる）`;
  const title = document.createElement("div");
  title.className = "title";
  title.textContent = `${label}：${spec.name}`;
  const desc = document.createElement("div");
  desc.textContent = spec.description === spec.effect ? "" : spec.description;
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = `${spec.glyph ? `【${spec.glyph}】` : ""}${spec.effect} ／ 威力 ${damage.toFixed(1)} ／ 間隔 ${spec.cooldown.toFixed(2)}秒`;
  el.replaceChildren(rankEl, title, desc, meta);
  if (paysHp) {
    // HP を払う武器は気づかないうちに倒れやすいので、はっきり知らせる
    const warn = document.createElement("div");
    warn.className = "warn";
    warn.textContent = "⚠ HPを払って強くなる武器（HPバーの白い線より下では払わない）";
    el.append(warn);
  }
  el.classList.toggle("jackpot", rank === MAX_RANK);
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add("hidden"), 4000);
}

function showToast(titleText: string, lines: string[], ms = 4000): void {
  const el = $("toast");
  const title = document.createElement("div");
  title.className = "title";
  title.textContent = titleText;
  const rows = lines.map((t) => {
    const d = document.createElement("div");
    d.className = "meta";
    d.textContent = t;
    return d;
  });
  el.replaceChildren(title, ...rows);
  el.classList.remove("jackpot");
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add("hidden"), ms);
}

// 強化したとき、変わった数値を「前→後」で表示する
export function showUpgradeToast(name: string, fromLevel: number, before: LevelStats, after: LevelStats): void {
  const changes: string[] = [];
  if (after.damage !== before.damage) changes.push(`威力 ${before.damage.toFixed(1)}→${after.damage.toFixed(1)}`);
  if (after.cooldown !== before.cooldown) changes.push(`間隔 ${before.cooldown.toFixed(2)}→${after.cooldown.toFixed(2)}秒`);
  // 強化は頻繁なので短く出す（武器一覧を長く隠さない）
  showToast(`強化：${name}  Lv${fromLevel} → Lv${fromLevel + 1}`, [changes.join(" ／ ")], 2500);
}

// 武器のコードが重すぎる・壊れていて止めたとき
export function showBrokenToast(name: string, reason: string): void {
  showToast(`武器が止まった：${name}`, [`理由：${reason}`]);
}

export function showMaxLevelToast(name: string): void {
  showToast(`最大レベル：${name}`, ["これ以上は強化できません"]);
}

let hintTimer = 0;
// 開始直後に操作と目的を数秒だけ出す
export function showStartHint(): void {
  const el = document.getElementById("hint");
  if (!el) return;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  el.textContent = `${touch ? "画面をドラッグで移動" : "WASD / 矢印キーで移動"}・青いジェムを集めてレベルアップ・入力した言葉が武器になる・同じ武器を強化し続けると Lv${MAX_LEVEL} で覚醒・5分生き延びよう`;
  el.classList.remove("hidden");
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => el.classList.add("hidden"), 7000);
}

// 地域に入ったときに、画面中央に地域名を少しの間出す
let areaTimer: ReturnType<typeof setTimeout> | undefined;
let priorityUntil = 0;
// priority の知らせ（ボスの登場）は、表示中に地域名で上書きされない
let pendingArea: { name: string; priority: boolean } | null = null;
let pendingTimer = 0;
// 画面（レベルアップ・覚醒など）が開いている間は、地域名・ボスの知らせを出さずに待ち、閉じてから出す（画面の裏に隠れないように）
const modalOpen = () => document.querySelector(".modal:not(.hidden)") !== null;

export function showAreaName(name: string, priority = false): void {
  const el = document.getElementById("area-name");
  if (!el) return;
  if (modalOpen()) {
    if (priority || !pendingArea?.priority) pendingArea = { name, priority };
    clearInterval(pendingTimer);
    pendingTimer = window.setInterval(() => {
      if (modalOpen() || !pendingArea) return;
      clearInterval(pendingTimer);
      const p = pendingArea;
      pendingArea = null;
      showAreaName(p.name, p.priority);
    }, 200);
    return;
  }
  if (!priority && performance.now() < priorityUntil) return;
  if (priority) priorityUntil = performance.now() + 2200;
  el.textContent = name;
  el.classList.remove("show");
  void el.offsetWidth; // 連続で出したときもアニメーションを最初からやり直す
  el.classList.add("show");
  clearTimeout(areaTimer);
  areaTimer = setTimeout(() => el.classList.remove("show"), 2200);
}
