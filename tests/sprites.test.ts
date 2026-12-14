import { describe, expect, it } from "vitest";
import { ANIM_FPS, ENEMY_SPRITES, PLAYER_SPRITE, SPRITE_DEFS, validateSprites } from "../src/game/sprites";

describe("ドット絵", () => {
  it("全フレームが16×16で、使っている色がすべてパレットにある", () => {
    expect(validateSprites()).toEqual([]);
  });

  it("主人公と敵5種類に絵とアニメ速度がある", () => {
    expect(ENEMY_SPRITES).toHaveLength(5);
    for (const name of [PLAYER_SPRITE, ...ENEMY_SPRITES]) {
      expect(SPRITE_DEFS[name]?.frames).toHaveLength(2);
      expect(ANIM_FPS[name]).toBeGreaterThan(0);
    }
  });
});
