const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface AwakenReveal {
  name: string;
  description: string;
  changes: string[];
  note?: string;
}

// 覚醒画面。「覚醒しようとしている…」→ 新しい名前と変化を見せ、プレイヤーが閉じるまで待つ。
export function showAwakening(oldName: string, run: (signal: AbortSignal) => Promise<AwakenReveal>): Promise<void> {
  const modal = $("awaken");
  const pre = $("awaken-pre");
  const skip = $<HTMLButtonElement>("awaken-skip");
  const ok = $<HTMLButtonElement>("awaken-ok");
  const revealIds = ["awaken-title", "awaken-from", "awaken-name", "awaken-desc", "awaken-changes", "awaken-note"];

  return new Promise((resolve) => {
    const ctl = new AbortController();
    const onSkip = () => ctl.abort();

    for (const id of revealIds) $(id).classList.add("hidden");
    ok.classList.add("hidden");
    pre.textContent = `${oldName} が覚醒しようとしている…`;
    pre.classList.remove("hidden");
    skip.addEventListener("click", onSkip);
    modal.classList.remove("hidden");
    const skipTimer = setTimeout(() => skip.classList.remove("hidden"), 3000);

    void run(ctl.signal).then((r) => {
      clearTimeout(skipTimer);
      skip.classList.add("hidden");
      skip.removeEventListener("click", onSkip);
      pre.classList.add("hidden");

      $("awaken-from").textContent = oldName;
      $("awaken-name").textContent = r.name;
      $("awaken-desc").textContent = r.description;
      $("awaken-changes").replaceChildren(...r.changes.map((t) => {
        const li = document.createElement("li");
        li.textContent = t;
        return li;
      }));
      $("awaken-note").textContent = r.note ?? "";
      for (const id of revealIds) $(id).classList.toggle("hidden", id === "awaken-note" && !r.note);
      ok.classList.remove("hidden");

      let keyTimer = 0;
      const close = () => {
        clearTimeout(keyTimer); // 300ms 以内に閉じたとき、後から Enter の受付が付いて残らないように
        ok.removeEventListener("click", close);
        window.removeEventListener("keydown", onKey);
        modal.classList.add("hidden");
        resolve();
      };
      const onKey = (e: KeyboardEvent) => { if (e.key === "Enter") close(); };
      ok.addEventListener("click", close);
      // 直前のキー操作で即閉じないよう少し待ってから Enter を受け付ける
      keyTimer = window.setTimeout(() => {
        window.addEventListener("keydown", onKey);
        ok.focus(); // キーボード・読み上げの人がそのまま「続ける」に届くように
      }, 300);
    });
  });
}
