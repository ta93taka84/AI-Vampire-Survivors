// ステージの配置（道と置物）を区画ごとに決める。描画はしない（stage.ts が描く）。
// 区画の座標から乱数の種を作るので、同じ区画はいつ訪れても同じ景色になる。
// 置物はすべて見た目だけで、当たり判定はない。

export const CHUNK = 512; // 区画の一辺（ワールド座標）。区画 (0,0) の中心が開始地点
export const ROAD_WIDTH = 56;

// 地域の切り替わり（開始地点からの距離）。間はなめらかに混ぜる
export const BIOME_RANGE = {
  // 5分のプレイで歩いて届く距離にする（速さ180/秒なので、まっすぐ歩けば森まで約4秒、遺跡まで約8秒）
  forest: { from: 600, to: 900 }, // 草原 → 森
  ruins: { from: 1400, to: 1700 }, // 森 → 遺跡
};

export type Biome = "meadow" | "forest" | "ruins";

export type PropType =
  | "tree" | "pine" | "bush" | "rock" | "stump" | "mushroom" | "flowers" | "pond"
  | "pillar" | "wall" | "grave" | "signpost" | "cart" | "campfire" | "fence" | "well" | "deadtree"
  | "flagstones" | "ruin";

// 置物の大きさ（配置時に重ならないための半径）
export const PROP_RADIUS: Record<PropType, number> = {
  tree: 34, pine: 28, bush: 16, rock: 14, stump: 12, mushroom: 10, flowers: 22, pond: 40,
  pillar: 16, wall: 40, grave: 12, signpost: 12, cart: 30, campfire: 16, fence: 36, well: 22, deadtree: 26,
  flagstones: 44, ruin: 96,
};

// 地面に貼りつく平たい置物。立っている物より先に描く
export const FLAT_PROPS: ReadonlySet<PropType> = new Set<PropType>(["flagstones", "ruin", "pond", "flowers"]);

// 木どうしは少し重ねて、森が密集して見えるようにする
const TREES: ReadonlySet<PropType> = new Set<PropType>(["tree", "pine"]);
export function minGap(a: PropType, b: PropType): number {
  const sum = PROP_RADIUS[a] + PROP_RADIUS[b];
  return TREES.has(a) && TREES.has(b) ? sum * 0.6 : sum + 6;
}

// 地域ごとの出やすさ（数字が大きいほど出やすい）
const BIOME_PROPS: Record<Biome, Partial<Record<PropType, number>>> = {
  meadow: { flowers: 5, bush: 4, rock: 3, tree: 2, fence: 1.5, signpost: 0.8, well: 0.5, cart: 0.6, pond: 0.7, stump: 1 },
  forest: { tree: 8, pine: 8, bush: 3, stump: 2, mushroom: 2.5, rock: 1, pond: 0.3 },
  ruins: { pillar: 3, wall: 2.5, grave: 3, flagstones: 3, rock: 2, deadtree: 2, stump: 0.6, campfire: 0.4 },
};

// 区画1つに置く数の範囲
const PROP_COUNT: Record<Biome, [number, number]> = {
  meadow: [4, 7],
  forest: [20, 28],
  ruins: [8, 12],
};

export interface Point { x: number; y: number }

// 道の1本分。始点（区画の辺）→ 制御点 → 終点（区画の中心付近）の2次ベジェ曲線
export interface RoadSegment { from: Point; control: Point; to: Point }

export interface Prop { type: PropType; x: number; y: number; flip: boolean; variant: number }

export interface ChunkLayout {
  cx: number;
  cy: number;
  origin: Point; // 区画の左上（ワールド座標）
  roads: RoadSegment[]; // 座標は区画の左上を原点とするローカル座標
  props: Prop[]; // 同上
}

// 整数の組から 32bit のハッシュを作る
export function hash(a: number, b: number, salt: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (v: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// 開始地点からの距離に応じた地域の割合（合計1）
export function biomeWeights(x: number, y: number): Record<Biome, number> {
  const d = Math.hypot(x, y);
  const forestIn = smooth(d, BIOME_RANGE.forest.from, BIOME_RANGE.forest.to);
  const ruinsIn = smooth(d, BIOME_RANGE.ruins.from, BIOME_RANGE.ruins.to);
  return { meadow: 1 - forestIn, forest: forestIn * (1 - ruinsIn), ruins: forestIn * ruinsIn };
}

export function chunkOf(x: number, y: number): { cx: number; cy: number } {
  return { cx: Math.floor((x + CHUNK / 2) / CHUNK), cy: Math.floor((y + CHUNK / 2) / CHUNK) };
}

// 区画どうしの境目に道が通るか、通るなら境目のどこか。
// 境目ごとに決めるので、隣り合う2つの区画で必ず同じ答えになる。
// 東西の境目: 区画 (cx,cy) と (cx+1,cy) の間。南北の境目: (cx,cy) と (cx,cy+1) の間
const EDGE_MARGIN = 110; // 道が区画の角に寄りすぎないように
function edgeRoad(kind: "ew" | "ns", cx: number, cy: number): number | null {
  if (kind === "ew" && cy === 0) return 0; // 開始地点を東西に通る街道は必ずつなぐ
  const r = seeded(hash(cx, cy, kind === "ew" ? 101 : 202));
  if (r() > 0.32) return null;
  return (r() - 0.5) * (CHUNK - EDGE_MARGIN * 2);
}

export function chunkLayout(cx: number, cy: number): ChunkLayout {
  const origin = { x: cx * CHUNK - CHUNK / 2, y: cy * CHUNK - CHUNK / 2 };
  const rnd = seeded(hash(cx, cy, 7));
  const half = CHUNK / 2;

  // 道：つながる辺の点から、区画の中心付近の合流点へ
  const ends: { p: Point; inward: Point }[] = [];
  const east = edgeRoad("ew", cx, cy);
  const west = edgeRoad("ew", cx - 1, cy);
  const south = edgeRoad("ns", cx, cy);
  const north = edgeRoad("ns", cx, cy - 1);
  if (east !== null) ends.push({ p: { x: CHUNK, y: half + east }, inward: { x: -1, y: 0 } });
  if (west !== null) ends.push({ p: { x: 0, y: half + west }, inward: { x: 1, y: 0 } });
  if (south !== null) ends.push({ p: { x: half + south, y: CHUNK }, inward: { x: 0, y: -1 } });
  if (north !== null) ends.push({ p: { x: half + north, y: 0 }, inward: { x: 0, y: 1 } });

  const jitter = cy === 0 ? 30 : 70;
  const hub = { x: half + (rnd() - 0.5) * 2 * jitter, y: half + (rnd() - 0.5) * 2 * jitter };
  const roads: RoadSegment[] = ends.map(({ p, inward }) => ({
    from: p,
    // 辺に垂直に入るよう制御点を内側へ伸ばす（隣の区画の道となめらかにつながる）
    control: { x: p.x + inward.x * 150, y: p.y + inward.y * 150 },
    to: hub,
  }));

  // 置物
  const w = biomeWeights(origin.x + half, origin.y + half);
  const props: Prop[] = [];
  const occupied: { x: number; y: number; type: PropType }[] = [];
  const roadSamples = roads.flatMap((s) => sampleRoad(s, 16));
  const place = (type: PropType, x: number, y: number) => {
    props.push({ type, x, y, flip: rnd() < 0.5, variant: Math.floor(rnd() * 3) });
    occupied.push({ x, y, type });
  };
  const fits = (type: PropType, x: number, y: number) => {
    const r = PROP_RADIUS[type];
    return roadSamples.every((p) => Math.hypot(p.x - x, p.y - y) > ROAD_WIDTH / 2 + r + 4)
      && occupied.every((o) => Math.hypot(o.x - x, o.y - y) > minGap(o.type, type));
  };
  // 区画の外にはみ出すと隣の区画の絵で切れるので、半径ぶん内側に置く
  const randomSpot = (r: number) => ({ x: r + rnd() * (CHUNK - r * 2), y: r + rnd() * (CHUNK - r * 2) });

  // 行き止まりには焚き火の跡か道しるべを置く
  if (roads.length === 1) {
    const type: PropType = rnd() < 0.5 ? "campfire" : "signpost";
    props.push({ type, x: hub.x, y: hub.y, flip: rnd() < 0.5, variant: 0 });
    occupied.push({ x: hub.x, y: hub.y, type });
  }

  // 遺跡では、ときどき建物の跡（石床と崩れた壁と柱）を置く
  if (rnd() < w.ruins * 0.55) {
    for (let t = 0; t < 10; t++) {
      const { x, y } = randomSpot(PROP_RADIUS.ruin);
      if (fits("ruin", x, y)) { place("ruin", x, y); break; }
    }
  }

  const pool = mixPool(w);
  const [lo, hi] = mixCount(w);
  const want = lo + Math.floor(rnd() * (hi - lo + 1));
  for (let i = 0, tries = 0; i < want && tries < want * 15; tries++) {
    const type = pick(pool, rnd());
    const { x, y } = randomSpot(PROP_RADIUS[type]);
    if (!fits(type, x, y)) continue;
    place(type, x, y);
    i++;
  }
  // 平たい物を先に、立っている物は奥（上）から描くと、手前のものが重なって自然に見える
  props.sort((a, b) => Number(FLAT_PROPS.has(b.type)) - Number(FLAT_PROPS.has(a.type)) || a.y - b.y);
  return { cx, cy, origin, roads, props };
}

export function sampleRoad(s: RoadSegment, steps: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) pts.push(bezier(s, i / steps));
  return pts;
}

export function bezier(s: RoadSegment, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * s.from.x + 2 * u * t * s.control.x + t * t * s.to.x,
    y: u * u * s.from.y + 2 * u * t * s.control.y + t * t * s.to.y,
  };
}

function mixPool(w: Record<Biome, number>): [PropType, number][] {
  const total = new Map<PropType, number>();
  for (const biome of Object.keys(w) as Biome[]) {
    for (const [type, weight] of Object.entries(BIOME_PROPS[biome]) as [PropType, number][]) {
      total.set(type, (total.get(type) ?? 0) + weight * w[biome]);
    }
  }
  return [...total].filter(([, v]) => v > 0.01);
}

function mixCount(w: Record<Biome, number>): [number, number] {
  let lo = 0, hi = 0;
  for (const biome of Object.keys(w) as Biome[]) {
    lo += PROP_COUNT[biome][0] * w[biome];
    hi += PROP_COUNT[biome][1] * w[biome];
  }
  return [Math.round(lo), Math.round(hi)];
}

function pick(pool: [PropType, number][], r: number): PropType {
  const sum = pool.reduce((a, [, v]) => a + v, 0);
  let acc = r * sum;
  for (const [type, v] of pool) {
    acc -= v;
    if (acc <= 0) return type;
  }
  return pool[pool.length - 1][0];
}
