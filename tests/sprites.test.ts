import { describe, expect, it } from "vitest";
import { BOSSES, ENEMY_KINDS } from "../src/config";
import { ALL_SPRITES, ART, ENEMY_SPRITES, gridOf, sizeOf } from "../src/game/sprites";

describe("ドット絵", () => {

  it("主人公と敵5種類とボス3体があり、設定の敵・ボスはすべて絵がある", () => {
    expect(ENEMY_SPRITES).toHaveLength(5);
    expect(ALL_SPRITES).toHaveLength(9);
    for (const k of [...ENEMY_KINDS, ...BOSSES]) expect(ART[k.sprite]).toBeDefined();
  });

  it("ボスは時刻順に並び、後のボスほど HP・経験値・大きさが上", () => {
    for (let i = 1; i < BOSSES.length; i++) {
      expect(BOSSES[i].at).toBeGreaterThan(BOSSES[i - 1].at);
      expect(BOSSES[i].hp).toBeGreaterThan(BOSSES[i - 1].hp);
      expect(BOSSES[i].xp).toBeGreaterThan(BOSSES[i - 1].xp);
      expect(BOSSES[i].size).toBeGreaterThan(BOSSES[i - 1].size);
    }
  });

  it.each(ALL_SPRITES)("%s は決まったマス目の正方形で、使う文字はすべて色の一覧にあり、16色以内", (name) => {
    const grid = gridOf(name);
    expect(grid).toHaveLength(sizeOf(name));
    for (const row of grid) expect(row).toHaveLength(sizeOf(name));
    const used = new Set(grid.join("").replaceAll(".", ""));
    for (const ch of used) expect(ART[name].palette[ch], `${name} の "${ch}"`).toBeDefined();
    expect(Object.keys(ART[name].palette).length).toBeLessThanOrEqual(16);
  });
});
