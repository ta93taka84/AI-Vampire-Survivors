import { describe, expect, it } from "vitest";
import { BOSSES, ENEMY_KINDS } from "../src/config";
import { ALL_SPRITES, ART, ENEMY_SPRITES, frameCount, gridOf, sizeOf, SPRITE_SCALE, SPRITE_SIZE } from "../src/game/sprites";

describe("ドット絵", () => {

  it("主人公と敵5種類とボス3体があり、設定の敵・ボスはすべて表示の対象にある", () => {
    expect(ENEMY_SPRITES).toHaveLength(5);
    expect(ALL_SPRITES).toHaveLength(9);
    for (const k of [...ENEMY_KINDS, ...BOSSES]) expect(ALL_SPRITES).toContain(k.sprite);
  });

  it("表示は全員同じ整数倍で、マス目の大きさが見た目の大きさの倍率どおり", () => {
    expect(Number.isInteger(SPRITE_SCALE)).toBe(true);
    for (const k of [...ENEMY_KINDS, ...BOSSES]) {
      expect(Number.isInteger(SPRITE_SIZE * k.size), `${k.sprite} のマス目`).toBe(true);
      expect(sizeOf(k.sprite)).toBe(SPRITE_SIZE * k.size);
    }
  });

  it("ボスは時刻順に並び、後のボスほど HP・経験値・大きさが上", () => {
    for (let i = 1; i < BOSSES.length; i++) {
      expect(BOSSES[i].at).toBeGreaterThan(BOSSES[i - 1].at);
      expect(BOSSES[i].hp).toBeGreaterThan(BOSSES[i - 1].hp);
      expect(BOSSES[i].xp).toBeGreaterThan(BOSSES[i - 1].xp);
      expect(BOSSES[i].size).toBeGreaterThan(BOSSES[i - 1].size);
    }
  });

  it("絵のないキャラも含め、全員を表示できる（絵があるものは正方形で、使う文字はすべて色の一覧にあり16色以内）", () => {
    for (const name of ALL_SPRITES) {
      const art = ART[name];
      if (!art) continue;
      for (let f = 0; f < frameCount(name); f++) {
        const grid = gridOf(name, f);
        expect(grid).toHaveLength(sizeOf(name));
        for (const row of grid) expect(row, `${name} のコマ${f}`).toHaveLength(sizeOf(name));
        const used = new Set(grid.join("").replaceAll(".", ""));
        for (const ch of used) expect(art.palette[ch], `${name} のコマ${f} の "${ch}"`).toBeDefined();
      }
      expect(Object.keys(art.palette).length).toBeLessThanOrEqual(16);
    }
  });

  it("全キャラに絵があり、スライムとコウモリは伸び縮み・羽ばたきの3コマを持つ", () => {
    for (const name of ALL_SPRITES) expect(ART[name], name).toBeDefined();
    expect(frameCount("slime")).toBe(3);
    expect(frameCount("bat")).toBe(3);
  });
});
