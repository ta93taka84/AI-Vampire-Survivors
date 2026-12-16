import Phaser from "phaser";

// 武器の「字」（glyph の弾・文字の演出）を描く。Text を使い回し、毎フレーム必要な数だけ表示する
const MAX = 400;

export class GlyphLayer {
  private pool: Phaser.GameObjects.Text[] = [];
  private used = 0;

  constructor(private scene: Phaser.Scene) {}

  begin(): void {
    this.used = 0;
  }

  draw(x: number, y: number, text: string, color: string, size: number, alpha = 1, angle = 0): void {
    if (!text || this.used >= MAX) return;
    let t = this.pool[this.used];
    if (!t) {
      t = this.scene.add.text(0, 0, "", { fontFamily: "'Noto Sans JP', sans-serif", fontStyle: "bold", stroke: "#000000", strokeThickness: 3 });
      t.setOrigin(0.5, 0.5).setDepth(6);
      this.pool.push(t);
    }
    this.used += 1;
    const px = `${Math.max(8, Math.round(size))}px`;
    if (t.text !== text) t.setText(text);
    if (t.style.fontSize !== px) t.setFontSize(px);
    if (t.style.color !== color) t.setColor(color);
    t.setPosition(x, y).setAlpha(alpha).setRotation(angle).setVisible(true);
  }

  end(): void {
    for (let i = this.used; i < this.pool.length; i++) if (this.pool[i].visible) this.pool[i].setVisible(false);
  }
}
