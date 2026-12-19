import Phaser from "phaser";

// 武器の「字」（glyph の弾・文字の演出）を描く。Text を使い回し、毎フレーム必要な数だけ表示する。
// 「字・色・大きさ」の組ごとに Text を分けて使い回す（順番に使い回すと、毎フレーム別の字が入って描き直しが起きる）
const MAX = 400;

export class GlyphLayer {
  private byKey = new Map<string, Phaser.GameObjects.Text[]>();
  private usedOf = new Map<string, number>();
  private total = 0;
  private count = 0; // 作った Text の数

  constructor(private scene: Phaser.Scene) {
    // 字は作ったときのフォントで描いたまま使い回す。日本語のフォントの読み込みが後から終わったら、1回だけ描き直す
    const fonts = document.fonts;
    const redraw = () => { for (const list of this.byKey.values()) for (const t of list) if (t.active) t.updateText(); };
    fonts?.addEventListener?.("loadingdone", redraw);
    scene.events.once("shutdown", () => fonts?.removeEventListener?.("loadingdone", redraw));
  }

  private fx = 0;
  private fy = 0;

  // 主人公の位置を受け取り、その近くの字は薄く描く（字に主人公が埋もれないように）
  begin(focusX = 0, focusY = 1e9): void {
    this.usedOf.clear();
    this.total = 0;
    this.fx = focusX;
    this.fy = focusY;
  }

  draw(x: number, y: number, text: string, color: string, size: number, alpha = 1, angle = 0): void {
    if (!text || this.total >= MAX) return;
    // 大きさは2px刻みにまとめる（場の大きさで少しずつ変わる字が、毎回別の組にならないように）
    const px = Math.max(8, Math.round(size / 2) * 2);
    const key = `${text}|${color}|${px}`;
    let list = this.byKey.get(key);
    if (!list) {
      list = [];
      this.byKey.set(key, list);
    }
    const i = this.usedOf.get(key) ?? 0;
    let t = list[i];
    if (!t) {
      // 組が増えすぎたら（色や字の違う武器が多い）、使っていない組を消す
      if (this.count >= MAX) this.prune();
      t = this.scene.add.text(0, 0, text, { fontFamily: "'Noto Sans JP', sans-serif", fontStyle: "bold", stroke: "#000000", strokeThickness: 3, fontSize: `${px}px`, color });
      t.setOrigin(0.5, 0.5).setDepth(6);
      list.push(t);
      this.count += 1;
    }
    this.usedOf.set(key, i + 1);
    this.total += 1;
    if ((x - this.fx) ** 2 + (y - this.fy) ** 2 < 36 * 36) alpha *= 0.4;
    t.setPosition(x, y).setAlpha(alpha).setRotation(angle).setVisible(true);
  }

  end(): void {
    for (const [key, list] of this.byKey) {
      const used = this.usedOf.get(key) ?? 0;
      for (let i = used; i < list.length; i++) if (list[i].visible) list[i].setVisible(false);
    }
  }

  // このフレームで使っていない組の Text を消す
  private prune(): void {
    for (const [key, list] of this.byKey) {
      const used = this.usedOf.get(key) ?? 0;
      for (const t of list.splice(used)) {
        t.destroy();
        this.count -= 1;
      }
      if (list.length === 0) this.byKey.delete(key);
    }
  }
}
