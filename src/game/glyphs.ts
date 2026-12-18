import Phaser from "phaser";

// 武器の「字」（glyph の弾・文字の演出）を描く。Text を使い回し、毎フレーム必要な数だけ表示する
const MAX = 400;

export class GlyphLayer {
  private pool: Phaser.GameObjects.Text[] = [];
  private used = 0;

  constructor(private scene: Phaser.Scene) {}

  private fx = 0;
  private fy = 0;

  // 主人公の位置を受け取り、その近くの字は薄く描く（字に主人公が埋もれないように）
  begin(focusX = 0, focusY = 1e9): void {
    this.used = 0;
    this.fx = focusX;
    this.fy = focusY;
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
    // 書式は描き直さずに変え、変わったときだけ最後に1回描き直す
    const restyle = t.style.fontSize !== px || t.style.color !== color;
    if (restyle) {
      t.style.setStyle({ fontSize: px, color }, false, false);
      setTextQuiet(t, text);
      t.style.update(true); // 文字の大きさを測り直して1回だけ描く
    } else if (t.text !== text) t.setText(text);
    if ((x - this.fx) ** 2 + (y - this.fy) ** 2 < 36 * 36) alpha *= 0.4;
    t.setPosition(x, y).setAlpha(alpha).setRotation(angle).setVisible(true);
  }

  end(): void {
    for (let i = this.used; i < this.pool.length; i++) if (this.pool[i].visible) this.pool[i].setVisible(false);
  }
}

// 描き直さずに文字だけ差し替える（このあと style.update(true) で1回だけ描く）。Phaser の Text は setText のたびに描き直すため
export function setTextQuiet(t: Phaser.GameObjects.Text, text: string): void {
  (t as unknown as { _text: string })._text = text;
}
