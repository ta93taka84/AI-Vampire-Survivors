import Phaser from "phaser";

// 塗りつぶしの円（弾・場・爆発・覚醒の光）を、白い円の絵を色と大きさを変えて並べて描く。
// Graphics の fillCircle は毎フレーム円を三角形に分けて重かった（2026-12-19 の測定で武器の描画がゲームの JS の約半分）。
// 同じ絵なのでまとめて描ける。Image を使い回し、毎フレーム必要な数だけ表示する
const KEY = "circle-blob";
const TEX = 256; // 絵の直径。大きな場（半径220）でも縁がぼやけすぎない大きさ
const MAX = 800;

export class CircleLayer {
  private pool: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(private scene: Phaser.Scene, private depth = 0) {
    if (!scene.textures.exists(KEY)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(TEX / 2, TEX / 2, TEX / 2);
      g.generateTexture(KEY, TEX, TEX);
      g.destroy();
    }
  }

  begin(): void {
    this.used = 0;
  }

  // 円（x, y, 半径）。楕円は rx, ry を別に渡す
  fill(x: number, y: number, r: number, color: number, alpha: number, ry = r): void {
    if (this.used >= MAX || r <= 0 || alpha <= 0) return;
    let im = this.pool[this.used];
    if (!im) {
      im = this.scene.add.image(0, 0, KEY).setDepth(this.depth);
      this.pool.push(im);
    }
    this.used += 1;
    im.setPosition(x, y).setScale((r * 2) / TEX, (ry * 2) / TEX).setTint(color).setAlpha(alpha).setVisible(true);
  }

  end(): void {
    for (let i = this.used; i < this.pool.length; i++) if (this.pool[i].visible) this.pool[i].setVisible(false);
  }
}
