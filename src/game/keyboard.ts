import { clearTouch, touchVector } from "./touch";

// WASD / 矢印キーの押下状態。入力欄に文字を打っている間は反応しない。
const pressed = new Set<string>();

const MOVE_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);

function isTyping(e: KeyboardEvent): boolean {
  return e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
}

window.addEventListener("keydown", (e) => {
  if (isTyping(e) || !MOVE_KEYS.has(e.code)) return;
  pressed.add(e.code);
  e.preventDefault();
});
window.addEventListener("keyup", (e) => pressed.delete(e.code));
// フォーカスが外れたらキーが押しっぱなしにならないよう解除する
window.addEventListener("blur", () => pressed.clear());

export function clearKeys(): void {
  pressed.clear();
  clearTouch();
}

export function moveVector(): { x: number; y: number } {
  const t = touchVector();
  if (t.x !== 0 || t.y !== 0) return t;
  let x = 0;
  let y = 0;
  if (pressed.has("KeyA") || pressed.has("ArrowLeft")) x -= 1;
  if (pressed.has("KeyD") || pressed.has("ArrowRight")) x += 1;
  if (pressed.has("KeyW") || pressed.has("ArrowUp")) y -= 1;
  if (pressed.has("KeyS") || pressed.has("ArrowDown")) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}
