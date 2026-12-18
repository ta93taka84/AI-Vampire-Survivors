// テスト用のゲームスピード（×1・×2・×4）。1フレームにゲームの1ステップを倍率の回数だけ進める
const SPEEDS = [1, 2, 4] as const;
let index = 0;

export const gameSpeed = (): number => SPEEDS[index];

export function setupSpeedButton(button: HTMLButtonElement): void {
  const render = () => {
    button.textContent = `速度 ×${gameSpeed()}`;
    button.classList.toggle("active", gameSpeed() > 1);
  };
  button.addEventListener("click", () => {
    index = (index + 1) % SPEEDS.length;
    render();
    button.blur(); // フォーカスが残ると Enter/Space で押されてしまう
    // 入力画面の上から押したときは、入力欄に戻す（続けて打てるように）
    const input = document.getElementById("levelup-input") as HTMLInputElement | null;
    if (input && !document.getElementById("levelup")?.classList.contains("hidden")) input.focus();
  });
  render();
}
