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
