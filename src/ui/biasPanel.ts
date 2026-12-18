import { BIAS_THRESHOLD, runBiasTest, summarizeBias } from "../dev/biasTest";
import type { BiasRow } from "../dev/biasTest";
import { getGeneratorDeps } from "../weapons/deps";
import { uiPause } from "./pause";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const f = (n: number | undefined) => (n === undefined ? "-" : n.toFixed(2));

function cell(text: string, num = false): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  if (num) td.className = "num";
  return td;
}

function renderRow(r: BiasRow): HTMLTableRowElement {
  const tr = document.createElement("tr");
  const a = r.jaResult;
  const b = r.enResult;
  const mark = (x: typeof a) => (x.source === "llm" ? "" : `（${x.reason ?? x.source}）`);
  const sa = a.weapon.spec;
  const sb = b.weapon.spec;
  if (sa.key !== sb.key) tr.className = "mismatch";
  tr.append(
    cell(`${r.ja}${mark(a)}`),
    cell(`${r.en}${mark(b)}`),
    cell(`${sa.key} / ${sb.key}`),
    cell(`${sa.effect} / ${sb.effect}`),
    cell(`${sa.might} / ${sb.might}`, true),
    cell(`${f(a.weapon.scale)} / ${f(b.weapon.scale)}`, true),
  );
  return tr;
}

export function setupBiasPanel(): void {
  const modal = $("bias");
  const run = $<HTMLButtonElement>("bias-run");
  const status = $("bias-status");
  const tbody = $("bias-table").querySelector("tbody")!;
  const summary = $("bias-summary");
  let ctl: AbortController | null = null;

  const close = () => {
    if (modal.classList.contains("hidden")) return;
    ctl?.abort();
    modal.classList.add("hidden");
    window.removeEventListener("keydown", onEsc);
    uiPause.pop();
  };
  const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  $("bias-open").addEventListener("click", async () => {
    if (!modal.classList.contains("hidden")) return;
    uiPause.push();
    modal.classList.remove("hidden");
    window.addEventListener("keydown", onEsc);
    // 使えないときは、押す前に理由を出す
    const deps = await getGeneratorDeps();
    run.disabled = !deps.sample;
    if (!deps.sample) status.textContent = "Claude に接続できないため使えません（モック、または claude.ai の外で開いています）。";
  });
  $("bias-close").addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); }); // 背景のクリックでも閉じる

  run.addEventListener("click", async () => {
    run.blur(); // フォーカスが残ると Enter で再実行される
    run.disabled = true;
    tbody.replaceChildren();
    summary.textContent = "";
    const deps = await getGeneratorDeps();
    if (!deps.sample) {
      status.textContent = "Claude に接続できないため実行できません（claude.ai 上で開いたときだけ動きます）。";
      run.disabled = false;
      return;
    }
    ctl = new AbortController();
    status.textContent = "実行中… 0 / 10";
    const rows = await runBiasTest(deps, (row, i) => {
      tbody.append(renderRow(row));
      status.textContent = `実行中… ${i + 1} / 10`;
    }, ctl.signal);
    const s = summarizeBias(rows);
    status.textContent = "完了";
    summary.textContent =
      `比較できた組 ${s.pairs}（失敗 ${s.failed}）／ キー一致 ${s.keyMatch}/${s.pairs} ／ 作り直し ${s.retried} ／ ` +
      `言葉の強さ（might）の平均差（日−英）${f(s.meanMightDiff)}（絶対値平均 ${f(s.meanAbsMightDiff)}）／ ` +
      `判定：${s.pairs === 0 ? "判定不可" : s.biased ? `偏りあり（基準 ±${f(BIAS_THRESHOLD)} 超）` : `偏りなし（基準 ±${f(BIAS_THRESHOLD)} 以内）`}`;
    console.log("[bias]", rows, s);
    run.disabled = false;
  });
}
