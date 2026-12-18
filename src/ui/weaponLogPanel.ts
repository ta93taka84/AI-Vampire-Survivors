import { loadWeaponLog, summarizeLog } from "../dev/weaponLog";
import type { LogRow } from "../dev/weaponLog";
import { dbPromise, within } from "../llm/runtime";
import { rankOf } from "../weapons/balance";
import { rankStars } from "./hud";
import { uiPause } from "./pause";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const f = (n: number | undefined) => (n === undefined ? "-" : n.toFixed(2));

function cell(text: string, num = false): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  if (num) td.className = "num";
  return td;
}

function rankCell(rank: number): HTMLTableCellElement {
  const td = cell(rankStars(rank));
  td.className = `rank-${rank}`;
  return td;
}

function renderRow(r: LogRow): HTMLTableRowElement {
  const tr = document.createElement("tr");
  if (r.retried) tr.className = "raised";
  const date = r.createdAt ? new Date(r.createdAt).toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" }) : "-";
  tr.append(
    cell(r.firstInput),
    cell(r.spec.name),
    cell(r.spec.effect),
    cell(String(r.might), true),
    cell(f(r.tier), true),
    rankCell(rankOf(r.tier)),
    cell(r.retried ? `作り直し（${r.firstError ?? ""}）` : ""),
    cell(date),
  );
  return tr;
}

export function setupWeaponLogPanel(): void {
  const modal = $("log");
  const status = $("log-status");
  const tbody = $("log-table").querySelector("tbody")!;
  const summary = $("log-summary");

  const load = async () => {
    tbody.replaceChildren();
    summary.textContent = "";
    status.textContent = "読み込み中…";
    const db = await within(dbPromise, 3000);
    if (!db) {
      status.textContent = "共有DBに接続できないため表示できません（claude.ai 上で開いたときだけ動きます）。";
      return;
    }
    try {
      const rows = await loadWeaponLog(db);
      tbody.append(...rows.map(renderRow));
      const s = summarizeLog(rows);
      const ranks = [5, 4, 3, 2, 1].map((n) => `★${n} ${s.byRank[n] ?? 0}`).join("・");
      const mights = [5, 4, 3, 2, 1].map((n) => `${n}:${s.byMight[n] ?? 0}`).join("・");
      status.textContent = "";
      summary.textContent = s.count === 0 ? "まだ武器がありません。" :
        `${s.count}件 ／ 作り直し ${s.retried}件 ／ ランク ${ranks} ／ 言葉の強さ ${mights} ／ コードの平均 ${Math.round(s.meanCodeChars)}文字`;
      console.log("[weapon-log]", rows, s);
    } catch (e) {
      status.textContent = "読み込みに失敗しました。";
      console.error("[weapon-log]", e);
    }
  };

  const close = () => {
    if (modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    window.removeEventListener("keydown", onEsc);
    uiPause.pop();
  };
  const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  $("log-open").addEventListener("click", () => {
    if (!modal.classList.contains("hidden")) return;
    uiPause.push();
    modal.classList.remove("hidden");
    window.addEventListener("keydown", onEsc);
    void load();
  });
  $("log-reload").addEventListener("click", () => void load());
  $("log-close").addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); }); // 背景のクリックでも閉じる
}
