import { describe, expect, it } from "vitest";
import { finalizePixels } from "../src/game/pixelArt";
import { ANIM_FPS, ENEMY_SPRITES, frameList, IDLE_FRAMES, PLAYER_SPRITE, WALK_FRAMES } from "../src/game/sprites";

describe("ドット絵", () => {
  it("主人公と敵5種類に歩き4コマ、主人公には呼吸2コマがある", () => {
    expect(ENEMY_SPRITES).toHaveLength(5);
    const list = frameList();
    for (const name of [PLAYER_SPRITE, ...ENEMY_SPRITES]) {
      expect(list.filter((f) => f.name === name && f.anim === "walk")).toHaveLength(WALK_FRAMES);
      expect(ANIM_FPS[name]).toBeGreaterThan(0);
    }
    expect(list.filter((f) => f.name === PLAYER_SPRITE && f.anim === "idle")).toHaveLength(IDLE_FRAMES);
  });

  it("にじんだ色は使った色に寄せ、半透明は塗る／塗らないに分け、外側に黒い主線を付ける", () => {
    // 3×3 の真ん中だけ、少しにじんだ赤。右上の角は薄い半透明
    const d = new Uint8ClampedArray(3 * 3 * 4);
    d.set([250, 10, 5, 200], 4 * 4);
    d.set([255, 0, 0, 60], 2 * 4);
    const thick = new Uint8ClampedArray(d);
    finalizePixels(d, 3, 3, ["#ff0000", "#00ff00"], { thickness: 1 });
    expect([...d.slice(16, 20)]).toEqual([255, 0, 0, 255]); // 赤に寄せて不透明に
    expect(d[2 * 4 + 3]).toBe(0); // 角は半透明だったので塗らない（真ん中と上下左右で接しないので輪郭にもならない）
    expect(d[1 * 4 + 3]).toBe(255); // 真ん中の上は輪郭
    expect(d[1 * 4]).toBeLessThan(40); // 主線は黒
    // 主線を2ドットにすると、角まで埋まる
    finalizePixels(thick, 3, 3, ["#ff0000", "#00ff00"], { thickness: 2 });
    expect(thick[2 * 4 + 3]).toBe(255);
  });
});
