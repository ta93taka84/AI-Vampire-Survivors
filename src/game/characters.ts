// 主人公と敵の絵を表示する。敵は数百体になるので、画像を使い回す（プール）。
// 当たり判定は今までどおり円のまま（見た目だけの変更）。
// 絵は1体1枚。歩きは小さな跳ね、スライムは伸び縮み、コウモリは上下動と羽ばたきで見せる。
import Phaser from "phaser";
import { PLAYER } from "../config";
import { ENEMY_SPRITES, FOOT_MARGIN, makeSprites, PLAYER_SPRITE, sizeOf, type SpriteName, SPRITE_SCALE, SPRITE_SIZE, spriteKey } from "./sprites";
import type { Enemy } from "./types";

// 絵の足元を当たり判定の円の下端に合わせるため、基準点を足元に置く
const ORIGIN_Y = (SPRITE_SIZE - FOOT_MARGIN) / SPRITE_SIZE;
const PX = SPRITE_SCALE; // 1マスの大きさ。跳ねはマス単位で動かしてドットを崩さない
const BURN_TINT = 0xffa070;
const SLOW_TINT = 0x9ab8ff;
// 1秒あたりの歩数（跳ねる回数）
const STEP_RATE: Record<SpriteName, number> = { mage: 4, slime: 0, bat: 0, goblin: 5, skeleton: 4, knight: 3, ogre: 2, lich: 0, dragon: 1.5 };
const FLOAT_HEIGHT = 7 * PX; // コウモリと死霊の魔術師は地面から浮かせる（大きさの倍率を掛ける）

export class CharacterLayer {
  private shadows: Phaser.GameObjects.Graphics;
  private player: Phaser.GameObjects.Image;
  private pool: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {
    makeSprites(scene);
    this.shadows = scene.add.graphics().setDepth(-2);
    this.player = scene.add.image(0, 0, spriteKey(PLAYER_SPRITE)).setScale(SPRITE_SCALE).setOrigin(0.5, ORIGIN_Y);
  }

  draw(time: number, player: { x: number; y: number }, moving: boolean, facingLeft: boolean, enemies: Enemy[]): void {
    const sh = this.shadows;
    sh.clear();
    sh.fillStyle(0x0a1405, 0.35);

    // 主人公：歩いているときだけ小さく跳ねる
    const feet = player.y + PLAYER.radius;
    const hop = moving ? hopOf(time, STEP_RATE.mage, 0) : 0;
    this.player.setPosition(player.x, feet - hop).setFlipX(facingLeft).setDepth(depthOf(player.y));
    sh.fillEllipse(player.x, feet - 1, 30, 8);

    // 敵：足りない分だけ画像を足し、余った分は隠す
    while (this.pool.length < enemies.length) {
      this.pool.push(this.scene.add.image(0, 0, spriteKey(ENEMY_SPRITES[0])));
    }
    for (let i = 0; i < this.pool.length; i++) {
      const img = this.pool[i];
      const e = enemies[i];
      if (!e) {
        img.setVisible(false);
        continue;
      }
      const name = e.sprite as SpriteName;
      const n = sizeOf(name);
      const t = time + e.phase * 10;
      const ex = e.x;
      const ey = e.y + e.radius;
      // 大きさの倍率に合わせ、ボス（マス目が大きい絵）も同じ基準の大きさにそろえる
      const base = SPRITE_SCALE * e.size * (SPRITE_SIZE / n);
      let sx = base, sy = base, lift = 0;
      const unit = PX * e.size; // 動かす量も大きさに合わせる
      if (name === "slime") {
        // 伸び縮み（足元を基準に、縦に伸びると横は細る）
        const s = Math.sin(t * 5);
        sx *= 1 - 0.06 * s;
        sy *= 1 + 0.08 * s;
      } else if (name === "bat") {
        // 浮いて上下し、翼を縮めて羽ばたく
        lift = FLOAT_HEIGHT * e.size + Math.round(Math.sin(t * 4) * 2) * unit;
        sx *= 1 - 0.18 * Math.abs(Math.sin(t * 9));
      } else if (name === "lich") {
        // ゆっくり浮き沈みする
        lift = FLOAT_HEIGHT * e.size + Math.round(Math.sin(t * 1.5) * 2) * unit;
      } else {
        lift = hopOf(t, STEP_RATE[name], 0) * e.size;
      }
      img
        .setVisible(true)
        .setTexture(spriteKey(name))
        .setScale(sx, sy)
        .setOrigin(0.5, (n - FOOT_MARGIN) / n)
        .setPosition(ex, ey - lift)
        .setFlipX(player.x < e.x) // 主人公の方を向く
        .setDepth(depthOf(e.y));
      if (e.hitFlash > 0) img.setTintFill(0xffffff);
      else if (e.burnTimer > 0) img.setTint(BURN_TINT);
      else if (e.slowTimer > 0) img.setTint(SLOW_TINT);
      else img.clearTint();
      const w = e.radius * (name === "slime" ? 5.4 : name === "bat" || name === "lich" ? 2.4 : 2.8);
      sh.fillEllipse(ex, ey - 1, w, e.radius * 0.75);
    }
  }
}

// 歩きの跳ね：1歩ごとに1マス浮く
function hopOf(time: number, stepsPerSec: number, offset: number): number {
  return Math.floor(time * stepsPerSec * 2 + offset) % 2 === 1 ? PX : 0;
}

// 下にいるものほど手前に描く。武器のエフェクト（深さ0）より奥、ステージ（-9）より手前
function depthOf(y: number): number {
  return -1 + Math.max(-0.9, Math.min(0.9, y * 1e-6));
}
