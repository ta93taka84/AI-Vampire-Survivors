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

      const close = () => {
        ok.removeEventListener("click", close);
        window.removeEventListener("keydown", onKey);
        modal.classList.add("hidden");
        resolve();
      };
      const onKey = (e: KeyboardEvent) => { if (e.key === "Enter") close(); };
      ok.addEventListener("click", close);
      // 直前のキー操作で即閉じないよう少し待ってから Enter を受け付ける
      setTimeout(() => window.addEventListener("keydown", onKey), 300);
    });
  });
}
