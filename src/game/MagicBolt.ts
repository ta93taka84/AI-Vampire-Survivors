import type { Bullet, Enemy, Vec } from "./types";

// フェーズ1の固定武器：一番近い敵に向けて弾を撃つ。
export class MagicBolt {
  readonly name = "マジックボルト";
  level = 1;
  private timer = 0;

  get damage() { return 10 * (1 + 0.25 * (this.level - 1)); }
  get cooldown() { return Math.max(0.25, 0.8 * Math.pow(0.9, this.level - 1)); }
  get count() { return 1 + Math.floor((this.level - 1) / 2); }
  readonly speed = 420;
  readonly pierce = 1;

  update(dt: number, player: Vec, enemies: Enemy[], bullets: Bullet[]): void {
    this.timer -= dt;
    if (this.timer > 0) return;

    const targets = nearest(player, enemies, this.count);
    if (targets.length === 0) return;
    this.timer = this.cooldown;

    for (const t of targets) {
      const dx = t.x - player.x;
      const dy = t.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      bullets.push({
        x: player.x, y: player.y,
        vx: (dx / d) * this.speed, vy: (dy / d) * this.speed,
        damage: this.damage,
        pierceLeft: this.pierce,
        life: 1.5,
        radius: 5,
        hit: new Set(),
      });
    }
  }
}

function nearest(p: Vec, enemies: Enemy[], n: number): Enemy[] {
  return enemies
    .filter((e) => !e.dead)
    .map((e) => ({ e, d: (e.x - p.x) ** 2 + (e.y - p.y) ** 2 }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.e);
}
