import Phaser from "phaser";

// 敵に当たったときのダメージ表示。★4・★5 の武器は大きく色付きで出す。
const MAX_ACTIVE = 80; // 多すぎると重く読めないので上限を設ける（超えたら一番古いものを使い回す）
const LIFE = 0.6;
const RISE = 28;

const STYLE_BY_RANK: Record<number, { color: string; size: number; bold: boolean }> = {
  1: { color: "#c8ccd8", size: 13, bold: false },
  2: { color: "#c8ccd8", size: 13, bold: false },
  3: { color: "#ffffff", size: 14, bold: false },
  4: { color: "#d2a8ff", size: 17, bold: true },
  5: { color: "#ffd36b", size: 21, bold: true },
};

interface Pop {
  text: Phaser.GameObjects.Text;
  age: number;
  y0: number;
}

export class DamageNumbers {
  private active: Pop[] = [];
  private pool: Phaser.GameObjects.Text[] = [];

  constructor(private scene: Phaser.Scene) {}

  add(x: number, y: number, amount: number, rank: number): void {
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
    const s = STYLE_BY_RANK[rank] ?? STYLE_BY_RANK[3];
    text.setText(String(Math.round(amount)))
      .setColor(s.color).setFontSize(s.size).setFontStyle(s.bold ? "bold" : "normal")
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
