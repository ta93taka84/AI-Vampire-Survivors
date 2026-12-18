// 画面（.modal）が開いた直後のタップを無視する。
// 移動中の指がそのまま触れて、強化・続ける・やり直しを決めてしまうのを防ぐ（キーにはすでに待ちがある）
const GUARD_MS = 400;

export function setupTapGuard(): void {
  const openedAt = new WeakMap<Element, number>();
  const watch = new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target as Element;
      const was = (m.oldValue ?? "").split(/\s+/).includes("hidden");
      if (was && !el.classList.contains("hidden")) openedAt.set(el, performance.now());
    }
  });
  for (const el of document.querySelectorAll(".modal")) {
    watch.observe(el, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }
  document.addEventListener("click", (e) => {
    const modal = (e.target as Element | null)?.closest?.(".modal");
    const t = modal ? openedAt.get(modal) : undefined;
    // e.detail > 0 は本当のクリック・タップ（キーで押したボタンは 0）
    if (t !== undefined && performance.now() - t < GUARD_MS && e.detail > 0) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
}
