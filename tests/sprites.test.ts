import { describe, expect, it } from "vitest";
import { ENEMY_SPRITES, gridOf, PLAYER_SPRITE, ART, SPRITE_SIZE, type SpriteName } from "../src/game/sprites";

describe("ドット絵", () => {
  const names = [PLAYER_SPRITE, ...ENEMY_SPRITES] as SpriteName[];

  it("主人公と敵5種類がある", () => {
    expect(ENEMY_SPRITES).toHaveLength(5);
  });

  it.each(names)("%s は 40×40 マスで、使う文字はすべて色の一覧にあり、16色以内", (name) => {
    const grid = gridOf(name);
    expect(grid).toHaveLength(SPRITE_SIZE);
    for (const row of grid) expect(row).toHaveLength(SPRITE_SIZE);
    const used = new Set(grid.join("").replaceAll(".", ""));
    for (const ch of used) expect(ART[name].palette[ch], `${name} の "${ch}"`).toBeDefined();
    expect(Object.keys(ART[name].palette).length).toBeLessThanOrEqual(16);
  });
});
