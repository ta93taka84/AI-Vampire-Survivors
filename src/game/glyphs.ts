import Phaser from "phaser";

// 武器の「字」（glyph の弾・文字の演出）を描く。Text を使い回し、毎フレーム必要な数だけ表示する。
// 「字・色・大きさ」の組ごとに Text を分けて使い回す（順番に使い回すと、毎フレーム別の字が入って描き直しが起きる）
const MAX = 400; // 1フレームに描く字の数
const SOFT = 24; // Text がこれを超えたら、使っていない組の Text を空きに回す
const CAP = 200; // 作る Text の上限

export class GlyphLayer {
  private byKey = new Map<string, Phaser.GameObjects.Text[]>();
  private usedOf = new Map<string, number>();
  private total = 0;
  private count = 0; // 作った Text の数
  private spare: Phaser.GameObjects.Text[] = []; // どの組にも入っていない Text

  constructor(private scene: Phaser.Scene) {
    // 字は作ったときのフォントで描いたまま使い回す。日本語のフォントの読み込みが後から終わったら、1回だけ描き直す
    const fonts = document.fonts;
    const redraw = () => { for (const t of [...this.spare, ...[...this.byKey.values()].flat()]) if (t.active) t.updateText(); };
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
      // 新しい組：空いている Text があれば書き直して使い回す（字が毎回違う武器で Text が増え続けないように）。
      // 無ければ上限まで作る
      const spare = this.spare.pop();
      if (spare) {
        if (spare.style.fontSize === `${px}px`) {
          spare.style.color = color; // 大きさが同じなら字の寸法の計り直しは要らない
          spare.setText(text);
        } else {
          spare.style.setStyle({ fontSize: `${px}px`, color }, false, false);
          (spare as unknown as { _text: string })._text = text; // 描き直さずに文字だけ差し替え、次の行で1回だけ描く
          spare.style.update(true);
        }
        t = spare;
      } else if (this.count < CAP) {
        t = this.scene.add.text(0, 0, text, { fontFamily: "'Noto Sans JP', sans-serif", fontStyle: "bold", stroke: "#000000", strokeThickness: 3, fontSize: `${px}px`, color });
        t.setOrigin(0.5, 0.5).setDepth(6);
        this.count += 1;
      } else return;
      list.push(t);
    }
    this.usedOf.set(key, i + 1);
    this.total += 1;
    if ((x - this.fx) ** 2 + (y - this.fy) ** 2 < 36 * 36) alpha *= 0.4;
    t.setPosition(x, y).setAlpha(alpha).setRotation(angle).setVisible(true);
  }

  end(): void {
    // Text が多いときは、このフレームで使わなかった分を組から外して空きに回す（次のフレームの新しい組で使い回す）
    const loose = this.count > SOFT;
    for (const [key, list] of this.byKey) {
      const used = this.usedOf.get(key) ?? 0;
      for (let i = used; i < list.length; i++) if (list[i].visible) list[i].setVisible(false);
      if (loose && list.length > used) {
        this.spare.push(...list.splice(used));
        if (list.length === 0) this.byKey.delete(key);
      }
    }
  }
}
