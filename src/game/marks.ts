// 敵に付く状態（武器スクリプトの mark 命令）。ゲーム本体と、強さを測る試しの戦闘の両方で使う
import type { MarkCmd } from "../weapons/script/api";
import type { Enemy, Mark, Vec } from "./types";

export const MARKS = {
  perEnemy: 8, // 1体に付けられる状態の数
  bossControl: 0.3, // ボスは止める・引く・押す・逃げるの時間が短い
  pullSpeed: 140, // power 1 のときの毎秒の移動
  pushSpeed: 180,
  bossMove: 0.2, // ボスは引く・押すで動きにくい
  fleeSpeed: 0.8, // 逃げるときは普段の速さのこの倍率
  maxWeak: 1, // 受けるダメージの増える割合の上限（2倍まで）
  dotStacks: 4, // 継続ダメージが重ねで強くなるのはここまで（試しの戦闘の硬い敵だけが重ねを溜めて強く測られるのを防ぐ）
};

const CONTROL = new Set(["stop", "pull", "push", "flee"]);
// 試しの戦闘で強すぎた武器は、作り直さずにこの種類の印の時間を縮める（tame）
const TAMED = new Set(["stop", "pull", "push", "flee", "slow", "weak"]);

// unit: 基準ダメージ 1 の実数（dot の強さに使う）
export function applyMark(e: Enemy, cmd: MarkCmd, unit: number, source: object | undefined, player: Vec, tame = 1): void {
  if (e.dead) return;
  const seconds = cmd.seconds * (e.boss && CONTROL.has(cmd.kind) ? MARKS.bossControl : 1) * (TAMED.has(cmd.kind) ? tame : 1);
  const old = e.marks.find((m) => m.name === cmd.name && m.kind === cmd.kind);
  if (old) {
    old.stacks = Math.min(10, old.stacks + cmd.stacks);
    old.left = Math.max(old.left, seconds);
    // 別の武器が同じ印を重ねたときは、重ねと時間だけ伸ばす（強さと手柄は最初に付けた武器のまま。乗っ取りを防ぐ）
    if (old.source !== source && old.source !== undefined) return;
    old.power = Math.max(old.power, cmd.power);
    old.dps = cmd.kind === "dot" ? old.power * unit : 0;
    old.source = source;
    return;
  }
  if (e.marks.length >= MARKS.perEnemy) return;
  e.marks.push({
    kind: cmd.kind, name: cmd.name, left: seconds, power: cmd.power, stacks: cmd.stacks,
    x: cmd.x ?? player.x, y: cmd.y ?? player.y, dps: cmd.kind === "dot" ? cmd.power * unit : 0, source,
  });
}

// 時間を進める。継続ダメージは onDot で与える（重ねの数だけ強い）
export function stepMarks(e: Enemy, dt: number, onDot: (e: Enemy, amount: number, source?: object) => void): void {
  if (e.marks.length === 0) return;
  for (const m of e.marks) {
    m.left -= dt;
    if (m.kind === "dot" && m.dps > 0) onDot(e, m.dps * Math.min(m.stacks, MARKS.dotStacks) * dt, m.source);
  }
  e.marks = e.marks.filter((m) => m.left > 0);
}

// 受けるダメージの倍率（weak）
export function weakness(e: Enemy): number {
  let w = 0;
  for (const m of e.marks) if (m.kind === "weak") w += m.power * Math.min(m.stacks, 3) / 3;
  return 1 + Math.min(MARKS.maxWeak, w);
}

// 主人公へ向かって歩く。状態で止まる・遅くなる・逃げる・引き寄せられる・押される
export function moveEnemy(e: Enemy, p: Vec, dt: number, speed: number): void {
  let f = 1;
  let flee = false;
  let pull: Mark | null = null;
  let push = 0;
  for (const m of e.marks) {
    if (m.kind === "stop") f = 0;
    else if (m.kind === "slow") f = Math.min(f, 1 - m.power * 0.9);
    else if (m.kind === "flee") flee = true;
    else if (m.kind === "pull" && (!pull || m.power > pull.power)) pull = m;
    else if (m.kind === "push") push = Math.max(push, m.power);
  }
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const s = speed * f * (flee ? -MARKS.fleeSpeed : 1);
  e.x += (dx / d) * s * dt;
  e.y += (dy / d) * s * dt;
  const heavy = e.boss ? MARKS.bossMove : 1;
  if (pull && f > 0) {
    const px = pull.x - e.x, py = pull.y - e.y, pd = Math.hypot(px, py);
    if (pd > 4) {
      const v = Math.min(pd, MARKS.pullSpeed * pull.power * heavy * dt);
      e.x += (px / pd) * v;
      e.y += (py / pd) * v;
    }
  }
  if (push > 0) {
    e.x -= (dx / d) * MARKS.pushSpeed * push * heavy * dt;
    e.y -= (dy / d) * MARKS.pushSpeed * push * heavy * dt;
  }
}

// スクリプトに見せる状態：名前 → 重ねの数
export function markSnapshot(e: Enemy): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of e.marks) out[m.name] = Math.max(out[m.name] ?? 0, m.stacks);
  return out;
}
