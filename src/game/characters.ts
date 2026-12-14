// 主人公と敵をドット絵で表示する。敵は数百体になるので、画像を使い回す（プール）。
// 当たり判定は今までどおり円のまま（見た目だけの変更）。
import Phaser from "phaser";
import { ENEMY, PLAYER } from "../config";
import {
  ANIM_FPS, ENEMY_SPRITES, frameKey, IDLE_FPS, IDLE_FRAMES, makeSprites, PLAYER_SPRITE, SPRITE_SCALE, SPRITE_SIZE, WALK_FRAMES,
} from "./sprites";
import type { Enemy } from "./types";

// 絵の足元（下端から2ドット上）を当たり判定の円の下端あたりに合わせる
const HALF = (SPRITE_SIZE * SPRITE_SCALE) / 2 - 2 * SPRITE_SCALE; // 足元は絵の下端から2マス上
const BURN_TINT = 0xffa070;
const SLOW_TINT = 0x9ab8ff;

export class CharacterLayer {
  private shadows: Phaser.GameObjects.Graphics;
  private player: Phaser.GameObjects.Image;
  private pool: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {
    makeSprites(scene);
    this.shadows = scene.add.graphics().setDepth(-2);
    this.player = scene.add.image(0, 0, frameKey(PLAYER_SPRITE, "idle", 0)).setScale(SPRITE_SCALE);
  }

  draw(time: number, player: { x: number; y: number }, moving: boolean, facingLeft: boolean, enemies: Enemy[]): void {
    const sh = this.shadows;
    sh.clear();
    sh.fillStyle(0x0a1405, 0.3);

    // 主人公：歩いているときは歩き、止まっているときは呼吸
    const key = moving
      ? frameKey(PLAYER_SPRITE, "walk", Math.floor(time * ANIM_FPS[PLAYER_SPRITE]) % WALK_FRAMES)
      : frameKey(PLAYER_SPRITE, "idle", Math.floor(time * IDLE_FPS) % IDLE_FRAMES);
    this.player
      .setTexture(key)
      .setPosition(player.x, player.y + PLAYER.radius - HALF)
      .setFlipX(facingLeft)
      .setDepth(depthOf(player.y));
    sh.fillEllipse(player.x, player.y + PLAYER.radius - 2, 32, 9);

    // 敵：足りない分だけ画像を足し、余った分は隠す
    while (this.pool.length < enemies.length) {
      this.pool.push(this.scene.add.image(0, 0, frameKey(ENEMY_SPRITES[0], "walk", 0)).setScale(SPRITE_SCALE));
    }
    for (let i = 0; i < this.pool.length; i++) {
      const img = this.pool[i];
      const e = enemies[i];
      if (!e) {
        img.setVisible(false);
        continue;
      }
      const name = ENEMY_SPRITES[e.kind];
      const frame = Math.floor(time * ANIM_FPS[name] + e.phase * WALK_FRAMES) % WALK_FRAMES;
      img
        .setVisible(true)
        .setTexture(frameKey(name, "walk", frame))
        .setPosition(e.x, e.y + ENEMY.radius - HALF)
        .setFlipX(player.x < e.x) // 主人公の方を向く
        .setDepth(depthOf(e.y));
      if (e.hitFlash > 0) img.setTintFill(0xffffff);
      else if (e.burnTimer > 0) img.setTint(BURN_TINT);
      else if (e.slowTimer > 0) img.setTint(SLOW_TINT);
      else img.clearTint();
      // コウモリは飛んでいるので影を小さく離す
      if (name === "bat") sh.fillEllipse(e.x, e.y + ENEMY.radius + 6, 22, 6);
      else sh.fillEllipse(e.x, e.y + ENEMY.radius - 2, name === "slime" ? 40 : 32, 9);
    }
  }
}

// 下にいるものほど手前に描く。武器のエフェクト（深さ0）より奥、ステージ（-9）より手前
function depthOf(y: number): number {
  return -1 + Math.max(-0.9, Math.min(0.9, y * 1e-6));
}
