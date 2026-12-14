import { loadWeaponLog, summarizeLog } from "../dev/weaponLog";
import type { LogRow } from "../dev/weaponLog";
import { dbPromise, within } from "../llm/runtime";
import { rankOf } from "../weapons/balance";
import { ARCHETYPE_LABEL, rankStars } from "./hud";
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
  if (r.raised) tr.className = "raised";
  const date = r.createdAt ? new Date(r.createdAt).toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" }) : "-";
  tr.append(
    cell(r.firstInput),
    cell(r.spec.name),
    cell(ARCHETYPE_LABEL[r.spec.archetype]),
    cell(f(r.rawPower), true),
    cell(f(r.power), true),
    rankCell(rankOf(r.power)),
    cell(r.raised ? "引き上げ" : ""),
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
      const kinds = Object.entries(s.byArchetype)
        .map(([k, n]) => `${ARCHETYPE_LABEL[k as keyof typeof ARCHETYPE_LABEL]} ${n}`).join("・");
      const ranks = [5, 4, 3, 2, 1].map((n) => `★${n} ${rows.filter((r) => rankOf(r.power) === n).length}`).join("・");
      status.textContent = "";
      summary.textContent = s.count === 0 ? "まだ武器がありません。" :
        `${s.count}件 ／ 強さ 最小 ${f(s.min)}・平均 ${f(s.mean)}・最大 ${f(s.max)} ／ 引き上げ ${s.raised}件 ／ ランク ${ranks} ／ 種類 ${kinds}`;
      console.log("[weapon-log]", rows, s);
    } catch (e) {
      status.textContent = "読み込みに失敗しました。";
      console.error("[weapon-log]", e);
    }
  };

  $("log-open").addEventListener("click", () => {
    if (!modal.classList.contains("hidden")) return;
    uiPause.push();
    modal.classList.remove("hidden");
    void load();
  });
  $("log-reload").addEventListener("click", () => void load());
  $("log-close").addEventListener("click", () => {
    modal.classList.add("hidden");
    uiPause.pop();
  });
}
