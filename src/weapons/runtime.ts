import type Phaser from "phaser";
import { ENEMY } from "../config";
import type { Bullet, Enemy, Vec } from "../game/types";
import { powerOf, rankOf } from "./balance";
import type { Element, WeaponSpec } from "./schema";

// 武器がゲームに触れるための窓口
export interface CombatContext {
  player: Vec;
  enemies: Enemy[];
  hit(e: Enemy, damage: number, weapon: Weapon): void;
}

export const ELEMENT_COLOR: Record<Element, number> = {
  fire: 0xff7a3d,
  ice: 0x7fd8ff,
  thunder: 0xfff05a,
  poison: 0x9be05a,
  holy: 0xfff6d0,
  none: 0xffe066,
};

export const MAX_LEVEL = 8;
const AWAKEN_GLOW = 0xffd36b;

// 色を白に寄せて明るくする（覚醒時）
function brighten(c: number, t: number): number {
  const ch = (s: number) => Math.round(((c >> s) & 0xff) + (255 - ((c >> s) & 0xff)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export interface LevelStats {
  damage: number;
  cooldown: number;
  count: number;
}

export abstract class Weapon {
  level = 1;
  awakened = false;
  protected timer = 0;
  readonly rank: number; // 作られたときの強さのランク（★1〜★5）。覚醒しても変えない
  // 覚醒で名前・効果・数値が差し替わるため書き換え可能
  constructor(public spec: WeaponSpec) {
    this.rank = rankOf(powerOf(spec));
  }

  get maxed() { return this.level >= MAX_LEVEL; }
  get color() {
    const c = ELEMENT_COLOR[this.spec.element];
    return this.awakened ? brighten(c, 0.35) : c;
  }

  awaken(spec: WeaponSpec): void {
    this.spec = spec;
    this.awakened = true;
  }

  // 覚醒した武器の光のにじみ
  protected glow(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
    if (!this.awakened) return;
    g.fillStyle(AWAKEN_GLOW, 0.25);
    g.fillCircle(x, y, r * 2.2);
    g.fillStyle(AWAKEN_GLOW, 0.5);
    g.fillCircle(x, y, r * 1.5);
  }
  // レベルによる強化（予算制の外側。成長はレベルで表現する）
  get damage() { return this.levelStats(this.level).damage; }
  get cooldown() { return this.levelStats(this.level).cooldown; }
  get count() { return this.levelStats(this.level).count; }

  // レベルで変わる数値（強化前後の比較表示にも使う）
  levelStats(level: number): LevelStats {
    return {
      damage: this.spec.damage * (1 + 0.2 * (level - 1)),
      cooldown: this.spec.cooldown * Math.pow(0.92, level - 1),
      count: this.spec.count + Math.floor((level - 1) / 3),
    };
  }

  abstract update(dt: number, ctx: CombatContext): void;
  abstract draw(g: Phaser.GameObjects.Graphics, player: Vec): void;

  // クールダウンが明けていれば true を返してタイマーを戻す
  protected ready(dt: number): boolean {
    this.timer -= dt;
    if (this.timer > 0) return false;
    this.timer = this.cooldown;
    return true;
  }
}

const dist2 = (a: Vec, b: Vec) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export function nearestEnemies(p: Vec, enemies: Enemy[], n: number, maxDist = Infinity): Enemy[] {
  return enemies
    .filter((e) => !e.dead && dist2(e, p) <= maxDist * maxDist)
    .map((e) => ({ e, d: dist2(e, p) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.e);
}

// 狙う方向。敵が足りないぶんは扇状に散らす。
function aimAngles(p: Vec, enemies: Enemy[], n: number): number[] {
  const targets = nearestEnemies(p, enemies, n);
  if (targets.length === 0) return [];
  const base = Math.atan2(targets[0].y - p.y, targets[0].x - p.x);
  return Array.from({ length: n }, (_, i) =>
    targets[i] ? Math.atan2(targets[i].y - p.y, targets[i].x - p.x) : base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.25,
  );
}

class ProjectileWeapon extends Weapon {
  private bullets: Bullet[] = [];

  update(dt: number, ctx: CombatContext): void {
    if (this.ready(dt)) {
      for (const a of aimAngles(ctx.player, ctx.enemies, this.count)) {
        this.bullets.push({
          x: ctx.player.x, y: ctx.player.y,
          vx: Math.cos(a) * this.spec.speed, vy: Math.sin(a) * this.spec.speed,
          damage: this.damage, pierceLeft: this.spec.pierce, life: 1.5,
          radius: 3 + 3 * this.spec.area, color: this.color, hit: new Set(),
        });
      }
    }
    this.bullets = stepBullets(this.bullets, dt, ctx, this);
  }

  draw(g: Phaser.GameObjects.Graphics): void {
    for (const b of this.bullets) this.glow(g, b.x, b.y, b.radius);
    g.fillStyle(this.color, 1);
    for (const b of this.bullets) g.fillCircle(b.x, b.y, b.radius);
  }
}

// 弾の移動と当たり判定。weapon が null の弾（split の破片）は追加効果なしでダメージだけ与える。
export function stepBullets(
  bullets: Bullet[], dt: number, ctx: CombatContext, weapon: Weapon | null,
  onPlainHit?: (e: Enemy, dmg: number, b: Bullet) => void,
): Bullet[] {
  for (const b of bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    for (const e of ctx.enemies) {
      if (b.pierceLeft < 0) break;
      if (e.dead || b.hit.has(e)) continue;
      if (dist2(e, b) < (ENEMY.radius + b.radius) ** 2) {
        b.hit.add(e);
        b.pierceLeft -= 1;
        if (weapon) ctx.hit(e, b.damage, weapon);
        else onPlainHit?.(e, b.damage, b);
      }
    }
  }
  return bullets.filter((b) => b.life > 0 && b.pierceLeft >= 0);
}

class OrbitWeapon extends Weapon {
  private angle = 0;
  private lastHit = new WeakMap<Enemy, number>();
  private clock = 0;

  private get radius() { return 50 + 30 * this.spec.area; }
  private get orbSize() { return 5 + 4 * this.spec.area; }

  private orbs(p: Vec): Vec[] {
    return Array.from({ length: this.count }, (_, i) => {
      const a = this.angle + (i / this.count) * Math.PI * 2;
      return { x: p.x + Math.cos(a) * this.radius, y: p.y + Math.sin(a) * this.radius };
    });
  }

  update(dt: number, ctx: CombatContext): void {
    this.clock += dt;
    this.angle += (this.spec.speed / 100) * dt; // speed 100〜700 → 毎秒 1〜7 ラジアン
    const hitR2 = (ENEMY.radius + this.orbSize) ** 2;
    for (const o of this.orbs(ctx.player)) {
      for (const e of ctx.enemies) {
        if (e.dead || dist2(e, o) > hitR2) continue;
        // 同じ敵へは cooldown 秒に1回だけ当たる
        if (this.clock - (this.lastHit.get(e) ?? -Infinity) < this.cooldown) continue;
        this.lastHit.set(e, this.clock);
        ctx.hit(e, this.damage, this);
      }
    }
  }

  draw(g: Phaser.GameObjects.Graphics, p: Vec): void {
    const orbs = this.orbs(p);
    for (const o of orbs) this.glow(g, o.x, o.y, this.orbSize);
    g.fillStyle(this.color, 1);
    for (const o of orbs) g.fillCircle(o.x, o.y, this.orbSize);
  }
}

class AuraWeapon extends Weapon {
  private flash = 0;
  private get radius() { return 40 + 40 * this.spec.area; }

  update(dt: number, ctx: CombatContext): void {
    this.flash = Math.max(0, this.flash - dt);
    if (!this.ready(dt)) return;
    this.flash = 0.12;
    const r2 = (this.radius + ENEMY.radius) ** 2;
    for (const e of ctx.enemies) if (!e.dead && dist2(e, ctx.player) < r2) ctx.hit(e, this.damage, this);
  }

  draw(g: Phaser.GameObjects.Graphics, p: Vec): void {
    g.fillStyle(this.color, this.flash > 0 ? 0.35 : 0.12);
    g.fillCircle(p.x, p.y, this.radius);
    if (this.awakened) {
      g.lineStyle(3, AWAKEN_GLOW, 0.7);
      g.strokeCircle(p.x, p.y, this.radius);
    }
  }
}

class BeamWeapon extends Weapon {
  private beams: { x1: number; y1: number; x2: number; y2: number; life: number }[] = [];
  private get length() { return 180 + 120 * this.spec.area; }
  private get width() { return 4 + 6 * this.spec.area; }

  update(dt: number, ctx: CombatContext): void {
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);
    if (!this.ready(dt)) return;

    const p = ctx.player;
    for (const a of aimAngles(p, ctx.enemies, this.count)) {
      const beam = { x1: p.x, y1: p.y, x2: p.x + Math.cos(a) * this.length, y2: p.y + Math.sin(a) * this.length, life: 0.15 };
      this.beams.push(beam);
      // 線分との距離で判定。ビームは貫通する。
      const reach = (this.width / 2 + ENEMY.radius) ** 2;
      for (const e of ctx.enemies) {
        if (!e.dead && segDist2(e, beam) < reach) ctx.hit(e, this.damage, this);
      }
    }
  }

  draw(g: Phaser.GameObjects.Graphics): void {
    for (const b of this.beams) {
      if (this.awakened) {
        g.lineStyle(this.width * 2.2, AWAKEN_GLOW, 0.3 * (b.life / 0.15));
        g.lineBetween(b.x1, b.y1, b.x2, b.y2);
      }
      g.lineStyle(this.width, this.color, b.life / 0.15);
      g.lineBetween(b.x1, b.y1, b.x2, b.y2);
    }
  }
}

function segDist2(p: Vec, s: { x1: number; y1: number; x2: number; y2: number }): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / (dx * dx + dy * dy)));
  return (p.x - (s.x1 + t * dx)) ** 2 + (p.y - (s.y1 + t * dy)) ** 2;
}

class AreaWeapon extends Weapon {
  private zones: { x: number; y: number; life: number; tick: number }[] = [];
  private get radius() { return 30 + 30 * this.spec.area; }
  private static readonly DURATION = 2;
  private static readonly TICK = 0.5;

  update(dt: number, ctx: CombatContext): void {
    if (this.ready(dt)) {
      // 近くの敵の足元に設置。敵がいなければ自分の周りに置く。
      const targets = nearestEnemies(ctx.player, ctx.enemies, this.count * 3, 400);
      for (let i = 0; i < this.count; i++) {
        const t = targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)] : null;
        const a = Math.random() * Math.PI * 2;
        this.zones.push({
          x: t ? t.x : ctx.player.x + Math.cos(a) * 120,
          y: t ? t.y : ctx.player.y + Math.sin(a) * 120,
          life: AreaWeapon.DURATION, tick: 0,
        });
      }
    }
    const r2 = (this.radius + ENEMY.radius) ** 2;
    for (const z of this.zones) {
      z.life -= dt;
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = AreaWeapon.TICK;
      // 1回あたりは半分のダメージ。持続全体で damage の約2倍。
      for (const e of ctx.enemies) if (!e.dead && dist2(e, z) < r2) ctx.hit(e, this.damage * 0.5, this);
    }
    this.zones = this.zones.filter((z) => z.life > 0);
  }

  draw(g: Phaser.GameObjects.Graphics): void {
    for (const z of this.zones) {
      g.fillStyle(this.color, 0.25 * Math.min(1, z.life / 0.3));
      g.fillCircle(z.x, z.y, this.radius);
      if (this.awakened) {
        g.lineStyle(2, AWAKEN_GLOW, 0.6 * Math.min(1, z.life / 0.3));
        g.strokeCircle(z.x, z.y, this.radius);
      }
    }
  }
}

export function createWeapon(spec: WeaponSpec): Weapon {
  switch (spec.archetype) {
    case "projectile": return new ProjectileWeapon(spec);
    case "orbit": return new OrbitWeapon(spec);
    case "aura": return new AuraWeapon(spec);
    case "beam": return new BeamWeapon(spec);
    case "area": return new AreaWeapon(spec);
  }
}
