import type Phaser from "phaser";
import type { GlyphLayer } from "../game/glyphs";
import type { Enemy, Vec } from "../game/types";
import { AWAKEN_BONUS } from "./awaken";
import { rankOf, seedOf } from "./balance";
import type { ReadyWeapon } from "./balance";
import { BASE_DAMAGE } from "./script/api";
import { ScriptCore } from "./script/engine";
import type { World } from "./script/engine";
import { ScriptBox } from "./script/sandbox";

// ゲームの中の武器1つ。Claude の書いたコードを箱で動かし、出した物を描く。

export const MAX_LEVEL = 8;
const AWAKEN_GLOW = 0xffd36b;

export interface LevelStats {
  damage: number; // 基準ダメージ 1 の実数（威力の表示に使う）
  cooldown: number;
}

const hex = (c: string) => parseInt(c.slice(1), 16);
const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
// 色を白に寄せて明るくする（覚醒時）
function brighten(c: number, t: number): number {
  const ch = (s: number) => Math.round(((c >> s) & 0xff) + (255 - ((c >> s) & 0xff)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export class Weapon {
  level = 1;
  awakened = false;
  readonly rank: number; // 作られたときの強さのランク（★1〜★5）。覚醒しても変えない
  private core: ScriptCore | null = null;
  private loadError: string | null = null;

  constructor(public ready: ReadyWeapon) {
    this.rank = rankOf(ready.spec.tier);
    this.load();
  }

  get spec() { return this.ready.spec; }
  get maxed() { return this.level >= MAX_LEVEL; }
  get broken(): string | null { return this.loadError ?? this.core?.broken ?? null; }
  get objectCount() { return this.core?.objectCount ?? 0; }
  get color(): number {
    const c = hex(this.spec.color);
    return this.awakened ? brighten(c, 0.35) : c;
  }

  private load(): void {
    this.core?.dispose();
    this.core = null;
    const box = ScriptBox.create(this.spec.code, seedOf(this.spec));
    if ("error" in box) this.loadError = box.error;
    else {
      this.loadError = null;
      this.core = new ScriptCore(box, this);
    }
  }

  awaken(ready: ReadyWeapon): void {
    this.ready = ready;
    this.awakened = true;
    this.load();
  }

  // レベルによる強化（試しの戦闘の外側。成長はレベルで表現する）
  levelStats(level: number, awakened = this.awakened): LevelStats {
    return {
      damage: BASE_DAMAGE * this.ready.scale * (1 + 0.2 * (level - 1)) * (awakened ? AWAKEN_BONUS.damage : 1),
      cooldown: this.spec.cooldown * Math.pow(0.92, level - 1),
    };
  }

  update(dt: number, world: World): void {
    if (!this.core || this.core.broken) return;
    const s = this.levelStats(this.level);
    this.core.update(dt, world, { cooldown: s.cooldown, unit: s.damage, level: this.level, awakened: this.awakened, tame: this.ready.tame });
  }

  notifyKill(e: Enemy, player: Vec): void {
    this.core?.notifyKill(e, player);
  }

  onHurt(amount: number): void {
    this.core?.onHurt(amount);
  }

  dispose(): void {
    this.core?.dispose();
    this.core = null;
  }

  draw(g: Phaser.GameObjects.Graphics, glyphs: GlyphLayer): void {
    const c = this.core;
    if (!c) return;
    const base = this.color;
    const col = (v?: string) => (v ? (this.awakened ? brighten(hex(v), 0.35) : hex(v)) : base);
    const glow = (x: number, y: number, r: number) => {
      if (!this.awakened) return;
      g.fillStyle(AWAKEN_GLOW, 0.12);
      g.fillCircle(x, y, r * 1.4);
    };

    for (const f of c.fields) {
      const fade = Math.min(1, (f.life - f.age) / 0.3, f.age / 0.15);
      g.fillStyle(col(f.color), 0.16 * fade);
      g.fillCircle(f.x, f.y, f.radius);
      g.lineStyle(2, this.awakened ? AWAKEN_GLOW : col(f.color), 0.5 * fade);
      g.strokeCircle(f.x, f.y, f.radius);
      // 色だけでは場の武器どうしを見分けにくいので、中心に武器の字を薄く出す
      if (this.spec.glyph) glyphs.draw(f.x, f.y, this.spec.glyph, css(col(f.color)), Math.min(48, f.radius * 0.7), 0.3 * fade);
    }
    for (const l of c.lines) {
      const a = Math.min(1, l.life / 0.1); // 最後の 0.1 秒だけ消えていく
      if (this.awakened) {
        g.lineStyle(l.width * 2, AWAKEN_GLOW, 0.3 * a);
        g.lineBetween(l.x1, l.y1, l.x2, l.y2);
      }
      g.lineStyle(l.width, col(l.color), a);
      g.lineBetween(l.x1, l.y1, l.x2, l.y2);
      g.lineStyle(Math.max(1, l.width * 0.4), 0xffffff, 0.8 * a); // 白い芯で背景から浮かせる
      g.lineBetween(l.x1, l.y1, l.x2, l.y2);
    }
    for (const b of c.bursts) {
      const t = 1 - b.life / 0.3;
      g.fillStyle(col(b.color), 0.35 * (1 - t));
      g.fillCircle(b.x, b.y, b.radius * (0.6 + 0.4 * t));
    }
    for (const s of c.shots) {
      const color = col(s.color);
      if (s.motion === "fall") {
        // 落ちてくる影と、上から近づく物
        const t = Math.min(1, s.age / s.life);
        g.fillStyle(0x000000, 0.25 + 0.25 * t);
        g.fillEllipse(s.x, s.y, s.radius * 2.4 * t + 4, s.radius * 1.2 * t + 2);
        const y = s.y - (1 - t) * 160;
        if (s.shape === "glyph" && s.glyph) glyphs.draw(s.x, y, s.glyph, css(color), s.radius * 2.4);
        else {
          g.fillStyle(color, 1);
          g.fillCircle(s.x, y, s.radius);
        }
        continue;
      }
      glow(s.x, s.y, s.radius);
      switch (s.shape) {
        case "ring":
          g.lineStyle(Math.max(2, s.radius * 0.35), color, 1);
          g.strokeCircle(s.x, s.y, s.radius);
          break;
        case "streak": {
          const v = Math.hypot(s.vx, s.vy) || 1;
          const len = s.radius * 3;
          g.lineStyle(Math.max(2, s.radius * 0.8), color, 1);
          g.lineBetween(s.x - (s.vx / v) * len, s.y - (s.vy / v) * len, s.x, s.y);
          break;
        }
        case "glyph":
          if (s.glyph) {
            glyphs.draw(s.x, s.y, s.glyph, css(color), s.radius * 2.4);
            break;
          }
        // 字が無ければ丸で描く
        // falls through
        default:
          g.fillStyle(color, 1);
          g.fillCircle(s.x, s.y, s.radius);
      }
    }
    for (const f of c.fx) {
      const t = f.age / f.life;
      const color = col(f.color);
      if (f.kind === "ring") {
        g.lineStyle(2, color, 1 - t);
        g.strokeCircle(f.x, f.y, f.size * (0.4 + t));
      } else if (f.kind === "spark") {
        g.fillStyle(color, 1 - t);
        for (let i = 0; i < 4; i++) {
          const a = i * 1.571 + f.size;
          g.fillCircle(f.x + Math.cos(a) * f.size * t, f.y + Math.sin(a) * f.size * t, 2);
        }
      } else if (f.text) {
        glyphs.draw(f.x, f.y - 20 * t, f.text, css(color), f.size, 1 - t);
      }
    }
  }
}
