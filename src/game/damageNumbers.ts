import Phaser from "phaser";
import { setTextQuiet } from "./glyphs";

// 敵に当たったときのダメージ表示。
const MAX_ACTIVE = 30;
const PER_FRAME = 6; // 1フレームに新しく出す数。文字の作り直しは重いので、額の大きいものから出す // 多すぎると重く読めないので上限を設ける（超えたら一番古いものを使い回す）
const LIFE = 0.6;
const RISE = 28;

// 大きさは額で決める（強い一撃ほど目立つ）。覚醒した武器は金色
const sizeOf = (amount: number) => Math.round(Math.min(24, 12 + 3 * Math.log10(amount)));

interface Pop {
  text: Phaser.GameObjects.Text;
  age: number;
  y0: number;
}

export class DamageNumbers {
  private active: Pop[] = [];
  private pool: Phaser.GameObjects.Text[] = [];

  constructor(private scene: Phaser.Scene) {}

  private pending: { x: number; y: number; amount: number; awakened: boolean }[] = [];

  add(x: number, y: number, amount: number, awakened = false): void {
    if (amount >= 1) this.pending.push({ x, y, amount, awakened });
  }

  private show(x: number, y: number, amount: number, awakened: boolean): void {
    let text = this.pool.pop();
    if (!text && this.active.length >= MAX_ACTIVE) {
      const oldest = this.active.shift()!;
      text = oldest.text;
    }
    if (!text) {
      text = this.scene.add.text(0, 0, "", { fontFamily: "'Noto Sans JP', sans-serif", stroke: "#000000", strokeThickness: 3 });
      text.setOrigin(0.5, 1).setDepth(10);
    }
    const size = sizeOf(amount);
    // 書式をまとめて変えてから文字を1回だけ描き直す（1回ずつ変えると、そのたびに描き直しが走る）
    // （setStyle・setText はそれぞれ描き直すので、書式は描き直さずに変え、最後に1回だけ描く）
    text.style.setStyle({ color: awakened ? "#ffd36b" : "#ffffff", fontSize: `${size}px`, fontStyle: size >= 18 || awakened ? "bold" : "normal" }, false, false);
    setTextQuiet(text, String(Math.round(amount)));
    text.style.update(true); // 文字の大きさを測り直して1回だけ描く
    text.setPosition(x + (Math.random() - 0.5) * 10, y - 12).setAlpha(1).setVisible(true);
    this.active.push({ text, age: 0, y0: text.y });
  }

  update(dt: number): void {
    if (this.pending.length > 0) {
      const top = this.pending.length > PER_FRAME ? this.pending.sort((a, b) => b.amount - a.amount).slice(0, PER_FRAME) : this.pending;
      for (const p of top) this.show(p.x, p.y, p.amount, p.awakened);
      this.pending = [];
    }
    this.active = this.active.filter((p) => {
      p.age += dt;
      if (p.age >= LIFE) {
        p.text.setVisible(false);
        this.pool.push(p.text);
        return false;
      }
      const t = p.age / LIFE;
      p.text.setY(p.y0 - RISE * t).setAlpha(1 - t * t);
      return true;
    });
  }
}
