import { describe, expect, it } from "vitest";
import { biomeWeights, CHUNK, chunkLayout, minGap, PROP_RADIUS, ROAD_WIDTH, sampleRoad } from "../src/game/stageLayout";

describe("ステージの区画生成", () => {
  it("同じ区画は何度作っても同じ配置になる", () => {
    expect(chunkLayout(3, -2)).toEqual(chunkLayout(3, -2));
  });

  it("開始地点の区画には東西の街道が通る", () => {
    const l = chunkLayout(0, 0);
    const xs = l.roads.map((r) => r.from.x);
    expect(xs).toContain(0);
    expect(xs).toContain(CHUNK);
  });

  it("隣り合う区画の道は境目の同じ点でつながる", () => {
    for (let cx = -6; cx <= 6; cx++) {
      for (let cy = -6; cy <= 6; cy++) {
        const here = chunkLayout(cx, cy);
        const right = chunkLayout(cx + 1, cy);
        const down = chunkLayout(cx, cy + 1);
        const toWorld = (l: typeof here, p: { x: number; y: number }) => `${l.origin.x + p.x},${l.origin.y + p.y}`;
        const east = here.roads.filter((r) => r.from.x === CHUNK).map((r) => toWorld(here, r.from));
        const west = right.roads.filter((r) => r.from.x === 0).map((r) => toWorld(right, r.from));
        expect(east).toEqual(west);
        const south = here.roads.filter((r) => r.from.y === CHUNK).map((r) => toWorld(here, r.from));
        const north = down.roads.filter((r) => r.from.y === 0).map((r) => toWorld(down, r.from));
        expect(south).toEqual(north);
      }
    }
  });

  it("置物は区画の内側にあり、道とも他の置物とも重ならない", () => {
    for (let cx = -8; cx <= 8; cx++) {
      for (let cy = -8; cy <= 8; cy++) {
        const l = chunkLayout(cx, cy);
        const road = l.roads.flatMap((s) => sampleRoad(s, 16));
        // 行き止まりの焚き火・道しるべは道の上に置くので除く
        const free = l.roads.length === 1 ? l.props.filter((p) => !(p.x === l.roads[0].to.x && p.y === l.roads[0].to.y)) : l.props;
        for (const p of free) {
          const r = PROP_RADIUS[p.type];
          expect(p.x - r).toBeGreaterThanOrEqual(0);
          expect(p.x + r).toBeLessThanOrEqual(CHUNK);
          for (const q of road) expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan(ROAD_WIDTH / 2 + r);
        }
        for (let i = 0; i < l.props.length; i++) {
          for (let j = i + 1; j < l.props.length; j++) {
            const a = l.props[i], b = l.props[j];
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(minGap(a.type, b.type));
          }
        }
      }
    }
  });

  it("開始地点から離れるほど 草原 → 森 → 遺跡 になる", () => {
    expect(biomeWeights(0, 0).meadow).toBe(1);
    expect(biomeWeights(500, 0).meadow).toBe(1);
    expect(biomeWeights(1100, 0).forest).toBe(1);
    expect(biomeWeights(1800, 0).ruins).toBe(1);
  });

  it("地域ごとに置かれる物が変わる", () => {
    const types = (cx: number, rows: number) =>
      new Set(Array.from({ length: rows * 2 + 1 }, (_, i) => chunkLayout(cx, i - rows).props.map((p) => p.type)).flat());
    const ruins = types(6, 4);
    expect(ruins.has("grave") || ruins.has("pillar")).toBe(true);
    expect(ruins.has("ruin")).toBe(true);
    const meadow = types(0, 1);
    expect(meadow.has("grave") || meadow.has("ruin")).toBe(false);
    // 森は草原より置物がずっと多い
    const count = (cx: number, cy: number) => chunkLayout(cx, cy).props.length;
    const forestCount = [[2, 0], [0, 2], [-2, 0], [0, -2]].reduce((a, [x, y]) => a + count(x, y), 0);
    const meadowCount = [[0, 0], [1, 0], [0, 1], [-1, 0]].reduce((a, [x, y]) => a + count(x, y), 0);
    expect(forestCount).toBeGreaterThan(meadowCount * 2);
  });
});
