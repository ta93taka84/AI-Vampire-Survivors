// スマホ用の浮かぶスティック。画面のどこかに指を置き、ドラッグした方向へ動く。
// マウスには反応しない（PC の操作は変えない）。

const RADIUS = 48; // この距離までドラッグすると最高速
const DEADZONE = 6;

let pointerId: number | null = null;
let origin = { x: 0, y: 0 };
let vec = { x: 0, y: 0 };

const base = document.createElement("div");
base.className = "stick-base hidden";
const knob = document.createElement("div");
knob.className = "stick-knob";
base.append(knob);
document.body.append(base);

function release(): void {
  pointerId = null;
  vec = { x: 0, y: 0 };
  base.classList.add("hidden");
}

export function setupTouchStick(area: HTMLElement): void {
  area.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || pointerId !== null) return;
    pointerId = e.pointerId;
    origin = { x: e.clientX, y: e.clientY };
    vec = { x: 0, y: 0 };
    base.style.left = `${origin.x}px`;
    base.style.top = `${origin.y}px`;
    knob.style.transform = "translate(-50%, -50%)";
    base.classList.remove("hidden");
    e.preventDefault();
  });
  // 指がモーダルの上などに移っても追えるよう window で受ける
  window.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pointerId) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    const d = Math.hypot(dx, dy);
    const k = Math.min(d, RADIUS);
    vec = d < DEADZONE ? { x: 0, y: 0 } : { x: (dx / d) * (k / RADIUS), y: (dy / d) * (k / RADIUS) };
    const kx = d > 0 ? (dx / d) * k : 0;
    const ky = d > 0 ? (dy / d) * k : 0;
    knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
  });
  const end = (e: PointerEvent) => { if (e.pointerId === pointerId) release(); };
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}

export function clearTouch(): void {
  release();
}

// 0〜1 の長さを持つ移動方向（押していなければ長さ0）
export function touchVector(): { x: number; y: number } {
  return vec;
}
