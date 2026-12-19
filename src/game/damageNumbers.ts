import Phaser from "phaser";

// 敵に当たったときのダメージ表示。
// 数字の絵（0〜9、縁取り付き）を1枚に描いておき、BitmapText で並べる。
// Text は1つずつ文字を描き直して別の絵になるため重かった（2026-12-19 の測定で CPU×4 の端末で約0.9ms/フレーム）
const MAX_ACTIVE = 30; // 多すぎると重く読めないので上限を設ける（超えたら一番古いものを使い回す）
const PER_FRAME = 6; // 1フレームに新しく出す数（額の大きいものから出す）
const LIFE = 0.6;
const RISE = 28;
const FONT = { key: "dmg-digits", bold: "dmg-digits-bold", px: 32, stroke: 5 };

// 大きさは額で決める（強い一撃ほど目立つ）。覚醒した武器は金色
const sizeOf = (amount: number) => Math.round(Math.min(24, 12 + 3 * Math.log10(amount)));

interface Pop {
  text: Phaser.GameObjects.BitmapText;
  age: number;
  y0: number;
}

// 白い数字（縁は黒）を等幅のマスに描き、数字だけの BitmapFont として登録する。色は tint で付ける
function makeDigitFont(scene: Phaser.Scene, key: string, bold: boolean): void {
  if (scene.cache.bitmapFont.exists(key)) return;
  const font = `${bold ? "bold " : ""}${FONT.px}px 'Noto Sans JP', sans-serif`;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = font;
  const dw = Math.ceil(Math.max(...[..."0123456789"].map((c) => probe.measureText(c).width)));
  const cw = dw + FONT.stroke * 2;
  const ch = Math.ceil(FONT.px * 1.25 + FONT.stroke * 2);
  const tex = scene.textures.createCanvas(key, cw * 10, ch)!;
  const ctx = tex.getContext();
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = FONT.stroke;
  ctx.strokeStyle = "#000000";
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 10; i++) {
    ctx.strokeText(String(i), cw * i + cw / 2, ch / 2);
    ctx.fillText(String(i), cw * i + cw / 2, ch / 2);
  }
  tex.refresh();
  // Parse は { data, texture, frame } を返す（型の宣言はこの形と違うので、実際の形で扱う）
  const entry = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: key, width: cw, height: ch, chars: "0123456789", charsPerRow: 10, lineSpacing: 0,
  } as unknown as Phaser.Types.GameObjects.BitmapText.RetroFontConfig) as unknown as { data: { chars: Record<string, { xAdvance: number }> } };
  // 等幅のマスの余白（縁取りの分）だけ字の間を詰める
  for (const c of Object.values(entry.data.chars)) c.xAdvance = Math.round(dw + FONT.stroke * 0.6);
  scene.cache.bitmapFont.add(key, entry);
}

export class DamageNumbers {
  private active: Pop[] = [];
  private pool: Phaser.GameObjects.BitmapText[] = [];
  private pending: { x: number; y: number; amount: number; awakened: boolean }[] = [];

  constructor(private scene: Phaser.Scene) {
    makeDigitFont(scene, FONT.key, false);
    makeDigitFont(scene, FONT.bold, true);
    // 日本語のフォントの読み込みが後から終わったら、数字の絵を描き直す（先に作ると代わりのフォントのままになる）
    const fonts = document.fonts;
    const redraw = () => {
      for (const [key, bold] of [[FONT.key, false], [FONT.bold, true]] as const) {
        scene.cache.bitmapFont.remove(key);
        scene.textures.remove(key);
        makeDigitFont(scene, key, bold);
      }
      for (const t of [...this.pool, ...this.active.map((p) => p.text)]) t.setFont(t.font);
    };
    fonts?.addEventListener?.("loadingdone", redraw);
    scene.events.once("shutdown", () => fonts?.removeEventListener?.("loadingdone", redraw));
  }

  add(x: number, y: number, amount: number, awakened = false): void {
    if (amount >= 1) this.pending.push({ x, y, amount, awakened });
  }

  private show(x: number, y: number, amount: number, awakened: boolean): void {
    let text = this.pool.pop();
    if (!text && this.active.length >= MAX_ACTIVE) text = this.active.shift()!.text;
    const size = sizeOf(amount);
    const key = size >= 18 || awakened ? FONT.bold : FONT.key;
    if (!text) {
      text = this.scene.add.bitmapText(0, 0, key, "");
      text.setOrigin(0.5, 1).setDepth(10);
    } else if (text.font !== key) text.setFont(key);
    // 絵は 32px で描いてあるので、縁取りを含む見た目の大きさが元の Text とほぼ同じになるよう 1.25 倍で並べる
    text.setFontSize(size * 1.25).setText(String(Math.round(amount)));
    text.setTint(awakened ? 0xffd36b : 0xffffff);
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
