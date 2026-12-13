import { BIAS_THRESHOLD, runBiasTest, summarizeBias } from "../dev/biasTest";
import type { BiasRow } from "../dev/biasTest";
import { getGeneratorDeps } from "../weapons/deps";
import { powerOf } from "../weapons/balance";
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
  if (a.spec.key !== b.spec.key) tr.className = "mismatch";
  tr.append(
    cell(`${r.ja}${mark(a)}`),
    cell(`${r.en}${mark(b)}`),
    cell(`${a.spec.key} / ${b.spec.key}`),
    cell(`${a.spec.archetype} / ${b.spec.archetype}`),
    cell(`${f(a.rawPower)} / ${f(b.rawPower)}`, true),
    cell(`${f(powerOf(a.spec))} / ${f(powerOf(b.spec))}`, true),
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

  $("bias-open").addEventListener("click", () => {
    if (!modal.classList.contains("hidden")) return;
    uiPause.push();
    modal.classList.remove("hidden");
  });
  $("bias-close").addEventListener("click", () => {
    ctl?.abort();
    modal.classList.add("hidden");
    uiPause.pop();
  });

  run.addEventListener("click", async () => {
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
      `比較できた組 ${s.pairs}（失敗 ${s.failed}）／ キー一致 ${s.keyMatch}/${s.pairs} ／ 種類一致 ${s.archetypeMatch}/${s.pairs} ／ ` +
      `素の強さの平均差（日−英）${f(s.meanRawDiff)} ／ 最終の平均差 ${f(s.meanFinalDiff)}（絶対値平均 ${f(s.meanAbsFinalDiff)}）／ ` +
      `判定：${s.pairs === 0 ? "判定不可" : s.biased ? `偏りあり（基準 ±${f(BIAS_THRESHOLD)} 超）` : `偏りなし（基準 ±${f(BIAS_THRESHOLD)} 以内）`}`;
    console.log("[bias]", rows, s);
    run.disabled = false;
  });
}
