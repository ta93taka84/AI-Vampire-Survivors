import { USED_STATS } from "../weapons/balance";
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

export function showResult(cleared: boolean, detail: string, onRetry: () => void): void {
  $("result-title").textContent = cleared ? "クリア！" : "ゲームオーバー";
  $("result-detail").textContent = detail;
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

const ARCHETYPE_LABEL = { projectile: "飛び道具", orbit: "周回", aura: "オーラ", beam: "ビーム", area: "範囲" };
const ELEMENT_LABEL = { fire: "炎", ice: "氷", thunder: "雷", poison: "毒", holy: "聖", none: "無" };
const ON_HIT_LABEL = { slow: "鈍足", burn: "燃焼", chain: "連鎖", split: "分裂", knockback: "ノックバック" };

const STAT_LABEL = { damage: "威力", cooldown: "間隔", count: "数", speed: "速度", pierce: "貫通", area: "範囲" };

let toastTimer = 0;

// 生成・強化された武器の内容を数秒表示する
export function showWeaponToast(spec: WeaponSpec, label: string): void {
  const el = $("toast");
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
  el.replaceChildren(title, desc, meta);
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add("hidden"), 4000);
}
