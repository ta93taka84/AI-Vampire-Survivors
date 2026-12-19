// 武器スクリプトが出せる命令と、その数値の範囲。
// スクリプトの出力は信用しない。ここで形をそろえ、範囲に丸め、知らないものは捨てる。

export const LIMITS = {
  codeChars: 4000, // コードの長さ
  memoryBytes: 4 * 1024 * 1024, // 箱1つのメモリ
  stackBytes: 32 * 1024, // 深いと、再帰＋try/finally で打ち切りが効くまで長くかかる
  callMs: 4, // 1回の呼び出しの時間（超えたらその回は打ち切り）
  hardCallMs: 40, // 1回がこれを超えること（打ち切りが遅れて効いた）が hardWindowMs 以内に2回あれば武器を止める
  hardWindowMs: 10000,
  loadMs: 50, // コードの読み込み
  budgetMsPerSec: 12, // 1秒あたりの合計時間
  overBudgetSeconds: 3, // 合計時間を超えた秒がこれだけ続いたら武器を止める
  errorSeconds: 3, // 呼ばれた呼び出しが全部エラーの秒がこれだけ続いたら武器を止める
  linesPerWeapon: 40, // 同時に描く線・爆発の数（超えた分は当たりだけ残して描かない）
  commandsPerCall: 40,
  eventsPerCall: 20, // hit・kill をまとめて渡す数
  hitsPerSec: 60,
  objectsPerWeapon: 60,
  objectsTotal: 400,
  fxPerSec: 30,
  outputChars: 64 * 1024, // 1回の呼び出しで返せる文字数
  enemiesVisible: 8, // g.enemies(n) で見える敵の数
  tickHz: 10,
  minCooldown: 0.2,
  maxCooldown: 4,
  healPerCall: 5,
  payPerSec: 10,
};

// ダメージの基準。スクリプトは「基準の何倍か」で書き、ゲームが武器の倍率とレベルを掛ける
export const BASE_DAMAGE = 10;

export const MOTIONS = ["straight", "homing", "orbit", "boomerang", "spiral", "fall", "still"] as const;
export const SHAPES = ["dot", "ring", "streak", "glyph"] as const;
export const MARK_KINDS = ["stop", "slow", "pull", "push", "flee", "dot", "weak", "tag"] as const;
export const FX_KINDS = ["ring", "spark", "text"] as const;

export type Motion = (typeof MOTIONS)[number];
export type Shape = (typeof SHAPES)[number];
export type MarkKind = (typeof MARK_KINDS)[number];
export type FxKind = (typeof FX_KINDS)[number];

export interface MarkCmd {
  kind: MarkKind;
  name: string; // 同じ名前は重なる（stacks）。別の武器が enemy.marks で読める
  seconds: number;
  power: number; // slow: 遅くする割合、dot: 毎秒のダメージ（基準の何倍か）、weak: 受けるダメージの増える割合、pull/push: 強さ
  stacks: number; // 足す重ねの数
  x?: number; // pull の中心（省略時は主人公）
  y?: number;
}

export interface ShotCmd {
  x?: number; y?: number; // 出る場所（省略時は主人公）
  angle?: number; toward?: number; // 向き（ラジアン）か、狙う敵の id
  speed: number; motion: Motion; radius: number; life: number; pierce: number; damage: number;
  shape: Shape; glyph: string; color?: string; rehit: number;
  orbitRadius: number; spin: number; turn: number;
  mark?: MarkCmd; burst?: { radius: number; damage: number; mark?: MarkCmd };
}
export interface FieldCmd {
  x?: number; y?: number; follow: boolean; radius: number; life: number; damage: number; color?: string; mark?: MarkCmd;
}
export interface LineCmd {
  x1?: number; y1?: number; angle?: number; toward?: number; x2?: number; y2?: number;
  length: number; width: number; damage: number; color?: string; mark?: MarkCmd;
}
export interface BurstCmd { x: number; y: number; radius: number; damage: number; color?: string; mark?: MarkCmd }
export interface FxCmd { kind: FxKind; x: number; y: number; color?: string; text: string; size: number; life: number }

export type Command =
  | { t: "shot"; c: ShotCmd }
  | { t: "field"; c: FieldCmd }
  | { t: "line"; c: LineCmd }
  | { t: "burst"; c: BurstCmd }
  | { t: "mark"; id: number; c: MarkCmd }
  | { t: "heal"; n: number }
  | { t: "pay"; n: number }
  | { t: "fx"; c: FxCmd };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, lo: number, hi: number, def: number) => (fin(v) ? clamp(v, lo, hi) : def);
const opt = (v: unknown, lo: number, hi: number) => (fin(v) ? clamp(v, lo, hi) : undefined);
const COORD = 1e5;
const oneOf = <T extends string>(list: readonly T[], v: unknown, def: T): T =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : def;
const text = (v: unknown, max: number): string =>
  typeof v === "string" ? Array.from(v.replace(/[\u0000-\u001f\u007f]/g, "")).slice(0, max).join("") : "";
export const color = (v: unknown): string | undefined =>
  typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : undefined;

export function markOf(v: unknown): MarkCmd | undefined {
  if (!isObj(v)) return undefined;
  const kind = oneOf(MARK_KINDS, v.kind, "tag");
  return {
    kind,
    name: text(v.name, 16) || kind,
    seconds: num(v.seconds, 0.1, 5, 1),
    power: kind === "dot" ? num(v.power, 0, 3, 0.5) : num(v.power, 0, 1, 0.5),
    stacks: Math.round(num(v.stacks, 1, 10, 1)),
    x: opt(v.x, -COORD, COORD),
    y: opt(v.y, -COORD, COORD),
  };
}

function shotOf(v: Obj): ShotCmd {
  const b = isObj(v.burst) ? v.burst : null;
  return {
    x: opt(v.x, -COORD, COORD), y: opt(v.y, -COORD, COORD),
    angle: opt(v.angle, -1e3, 1e3), toward: fin(v.toward) ? Math.round(v.toward) : undefined,
    speed: num(v.speed, 0, 900, 300),
    motion: oneOf(MOTIONS, v.motion, "straight"),
    radius: num(v.radius, 2, 60, 6),
    life: num(v.life, 0.1, 8, 1.5),
    pierce: Math.round(num(v.pierce, 0, 10, 0)),
    damage: num(v.damage, 0, 5, 1),
    shape: oneOf(SHAPES, v.shape, "dot"),
    glyph: text(v.glyph, 2),
    color: color(v.color),
    rehit: num(v.rehit, 0.2, 2, 0.5),
    orbitRadius: num(v.orbitRadius, 20, 250, 70),
    spin: num(v.spin, -12, 12, 3),
    turn: num(v.turn, 0, 10, 4),
    mark: markOf(v.mark),
    burst: b ? { radius: num(b.radius, 10, 160, 50), damage: num(b.damage, 0, 5, 1), mark: markOf(b.mark) } : undefined,
  };
}

// 箱から返ってきた命令の並びを、形のそろった命令に直す。壊れたものは捨てる
export function parseCommands(raw: unknown, cap: number): Command[] {
  if (!Array.isArray(raw)) return [];
  const out: Command[] = [];
  for (const item of raw.slice(0, cap)) {
    if (!Array.isArray(item) || typeof item[0] !== "string") continue;
    const [t, a, b] = item;
    if (t === "mark") {
      if (fin(a) && isObj(b)) out.push({ t, id: Math.round(a), c: markOf(b)! });
    } else if (t === "heal" || t === "pay") {
      if (fin(a)) out.push({ t, n: clamp(a, 0, t === "heal" ? LIMITS.healPerCall : LIMITS.payPerSec) });
    } else if (!isObj(a)) {
      continue;
    } else if (t === "shot") {
      out.push({ t, c: shotOf(a) });
    } else if (t === "field") {
      const x = opt(a.x, -COORD, COORD), y = opt(a.y, -COORD, COORD);
      out.push({ t, c: {
        x, y, follow: typeof a.follow === "boolean" ? a.follow : x === undefined || y === undefined,
        radius: num(a.radius, 10, 220, 60), life: num(a.life, 0.1, 10, 2), damage: num(a.damage, 0, 5, 1),
        color: color(a.color), mark: markOf(a.mark),
      } });
    } else if (t === "line") {
      out.push({ t, c: {
        x1: opt(a.x1, -COORD, COORD), y1: opt(a.y1, -COORD, COORD), angle: opt(a.angle, -1e3, 1e3),
        toward: fin(a.toward) ? Math.round(a.toward) : undefined, x2: opt(a.x2, -COORD, COORD), y2: opt(a.y2, -COORD, COORD),
        length: num(a.length, 20, 600, 250), width: num(a.width, 2, 40, 6), damage: num(a.damage, 0, 5, 1),
        color: color(a.color), mark: markOf(a.mark),
      } });
    } else if (t === "burst") {
      const x = opt(a.x, -COORD, COORD), y = opt(a.y, -COORD, COORD);
      if (x === undefined || y === undefined) continue;
      out.push({ t, c: { x, y, radius: num(a.radius, 10, 160, 50), damage: num(a.damage, 0, 5, 1), color: color(a.color), mark: markOf(a.mark) } });
    } else if (t === "fx") {
      const x = opt(a.x, -COORD, COORD), y = opt(a.y, -COORD, COORD);
      if (x === undefined || y === undefined) continue;
      out.push({ t, c: {
        kind: oneOf(FX_KINDS, a.kind, "spark"), x, y, color: color(a.color), text: text(a.text, 4),
        size: num(a.size, 4, 80, 16), life: num(a.life, 0.1, 1, 0.4),
      } });
    }
  }
  return out;
}
