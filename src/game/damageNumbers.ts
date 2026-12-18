import Phaser from "phaser";

// 敵に当たったときのダメージ表示。
const MAX_ACTIVE = 80; // 多すぎると重く読めないので上限を設ける（超えたら一番古いものを使い回す）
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

  add(x: number, y: number, amount: number, awakened = false): void {
    if (amount < 1) return;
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
    text.setText(String(Math.round(amount)))
      .setColor(awakened ? "#ffd36b" : "#ffffff").setFontSize(size).setFontStyle(size >= 18 || awakened ? "bold" : "normal")
      .setPosition(x + (Math.random() - 0.5) * 10, y - 12).setAlpha(1).setVisible(true);
    this.active.push({ text, age: 0, y0: text.y });
  }

  update(dt: number): void {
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
