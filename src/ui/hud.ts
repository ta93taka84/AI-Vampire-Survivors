import { MAX_RANK, powerOf, rankOf, USED_STATS } from "../weapons/balance";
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
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

let lastWeaponsKey = "";

export function updateHud(s: HudState): void {
  $("hp-bar").style.width = `${(Math.max(0, s.hp) / s.maxHp) * 100}%`;
  $("hp-text").textContent = `HP ${Math.ceil(Math.max(0, s.hp))} / ${s.maxHp}`;
  $("time").textContent = `${formatTime(s.elapsed)} / ${formatTime(s.runSeconds)}`;
  $("level").textContent = `Lv ${s.level}`;
  $("xp-bar").style.width = `${Math.min(1, s.xp / s.xpToNext) * 100}%`;

  // ボスがいる間だけ、名前と HP バーを出す
  const boss = $("boss");
  boss.hidden = !s.boss;
  if (s.boss) {
    $("boss-name").textContent = s.boss.name;
    $("boss-bar").style.width = `${(Math.max(0, s.boss.hp) / s.boss.maxHp) * 100}%`;
  }

  // 武器一覧は変化したときだけ書き換える
  const key = s.weapons.map((w) => `${w.name}:${w.level}`).join("|");
  if (key !== lastWeaponsKey) {
    lastWeaponsKey = key;
    const ul = $("weapons");
    ul.replaceChildren(
      ...s.weapons.map((w) => {
        const li = document.createElement("li");
        li.textContent = `${w.name}  Lv${w.level}`;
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

export function showResult(cleared: boolean, detail: string, weapons: WeaponStat[], onRetry: () => void): void {
  $("result-title").textContent = cleared ? "クリア！" : "ゲームオーバー";
  $("result-detail").textContent = detail;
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
      td(rankStars(w.rank), `rank-${w.rank}`),
      td(Math.round(w.damage).toLocaleString("ja-JP"), "num"),
      td(String(w.kills), "num"),
    );
    return tr;
  });
  $("result-weapons").querySelector("tbody")!.replaceChildren(...rows);
  const modal = $("result");
  modal.classList.remove("hidden");

  const retry = () => {
    window.removeEventListener("keydown", onKey);
    $("result-retry").removeEventListener("click", retry);
    modal.classList.add("hidden");
    onRetry();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "r" || e.key === "R" || e.key === "Enter") retry();
  };
  window.addEventListener("keydown", onKey);
  $("result-retry").addEventListener("click", retry);
}

export const ARCHETYPE_LABEL = { projectile: "飛び道具", orbit: "周回", aura: "オーラ", beam: "ビーム", area: "範囲" };
const ELEMENT_LABEL = { fire: "炎", ice: "氷", thunder: "雷", poison: "毒", holy: "聖", none: "無" };
export const ON_HIT_LABEL = { slow: "鈍足", burn: "燃焼", chain: "連鎖", split: "分裂", knockback: "ノックバック", lifesteal: "吸血", regen: "自動回復" };

const STAT_LABEL = { damage: "威力", cooldown: "間隔", count: "数", speed: "速度", pierce: "貫通", area: "範囲" };

let toastTimer = 0;

export const rankStars = (rank: number) => "★".repeat(rank) + "☆".repeat(MAX_RANK - rank);

// 生成・強化された武器の内容を数秒表示する
export function showWeaponToast(spec: WeaponSpec, label: string): void {
  const el = $("toast");
  const rank = rankOf(powerOf(spec));
  const rankEl = document.createElement("div");
  rankEl.className = `rank rank-${rank}`;
  rankEl.textContent = rank === MAX_RANK ? `${rankStars(rank)} 大当たり！` : rankStars(rank);
  const title = document.createElement("div");
  title.className = "title";
  title.textContent = `${label}：${spec.name}`;
  const desc = document.createElement("div");
  desc.textContent = spec.description;
  const meta = document.createElement("div");
  meta.className = "meta";
  const fx = spec.onHit.map((f) => ON_HIT_LABEL[f]).join("・") || "なし";
  meta.textContent =
    `${ARCHETYPE_LABEL[spec.archetype]} ／ ${ELEMENT_LABEL[spec.element]} ／ ` +
    USED_STATS[spec.archetype].map((k) => `${STAT_LABEL[k]}${spec[k]}`).join(" ") + ` ／ 効果：${fx}`;
  el.replaceChildren(rankEl, title, desc, meta);
  el.classList.toggle("jackpot", rank === MAX_RANK);
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add("hidden"), 4000);
}

function showToast(titleText: string, lines: string[]): void {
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
  toastTimer = window.setTimeout(() => el.classList.add("hidden"), 4000);
}

// 強化したとき、変わった数値を「前→後」で表示する
export function showUpgradeToast(name: string, fromLevel: number, before: LevelStats, after: LevelStats): void {
  const changes: string[] = [];
  if (after.damage !== before.damage) changes.push(`威力 ${before.damage.toFixed(1)}→${after.damage.toFixed(1)}`);
  if (after.cooldown !== before.cooldown) changes.push(`間隔 ${before.cooldown.toFixed(2)}秒→${after.cooldown.toFixed(2)}秒`);
  if (after.count !== before.count) changes.push(`数 ${before.count}→${after.count}`);
  showToast(`強化 Lv${fromLevel}→Lv${fromLevel + 1}：${name}`, [changes.join(" ／ ")]);
}

export function showMaxLevelToast(name: string): void {
  showToast(`最大レベル：${name}`, ["これ以上は強化できません"]);
}

// 地域に入ったときに、画面中央に地域名を少しの間出す
let areaTimer: ReturnType<typeof setTimeout> | undefined;
export function showAreaName(name: string): void {
  const el = document.getElementById("area-name");
  if (!el) return;
  el.textContent = name;
  el.classList.remove("show");
  void el.offsetWidth; // 連続で出したときもアニメーションを最初からやり直す
  el.classList.add("show");
  clearTimeout(areaTimer);
  areaTimer = setTimeout(() => el.classList.remove("show"), 2200);
}
