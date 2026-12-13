import Phaser from "phaser";
import { ENEMY, PLAYER, RUN_SECONDS, SPAWN, XP } from "../config";
import { showResult, updateHud } from "../ui/hud";
import { askWord } from "../ui/levelUpModal";
import { clearKeys, moveVector } from "./keyboard";
import { MagicBolt } from "./MagicBolt";
import type { Bullet, Enemy, Gem } from "./types";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class GameScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;

  private player = { x: 0, y: 0, hp: PLAYER.maxHp };
  private enemies: Enemy[] = [];
  private gems: Gem[] = [];
  private bullets: Bullet[] = [];
  private weapon = new MagicBolt();

  private elapsed = 0;
  private spawnTimer = 0;
  private level = 1;
  private xp = 0;
  private kills = 0;
  private pendingLevelUps = 0;
  private paused = false;
  private ended = false;

  constructor() {
    super("game");
  }

  create(): void {
    this.player = { x: 0, y: 0, hp: PLAYER.maxHp };
    this.enemies = [];
    this.gems = [];
    this.bullets = [];
    this.weapon = new MagicBolt();
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.pendingLevelUps = 0;
    this.paused = false;
    this.ended = false;

    this.g = this.add.graphics();
    this.cameras.main.centerOn(0, 0);
  }

  update(_time: number, deltaMs: number): void {
    // タブ復帰時などの大きな delta で敵がワープしないよう上限を設ける
    const dt = Math.min(deltaMs / 1000, 0.05);

    if (!this.paused && !this.ended) {
      this.step(dt);
      if (this.pendingLevelUps > 0 && !this.ended) void this.runLevelUps();
    }

    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.draw();
    updateHud({
      hp: this.player.hp,
      maxHp: PLAYER.maxHp,
      elapsed: this.elapsed,
      runSeconds: RUN_SECONDS,
      level: this.level,
      xp: this.xp,
      xpToNext: XP.toNext(this.level),
      weapons: [{ name: this.weapon.name, level: this.weapon.level }],
    });
  }

  private step(dt: number): void {
    this.elapsed += dt;
    const p = this.player;

    // 移動
    const mv = moveVector();
    p.x += mv.x * PLAYER.speed * dt;
    p.y += mv.y * PLAYER.speed * dt;

    this.spawn(dt);

    // 敵の移動と接触ダメージ
    const touch = (PLAYER.radius + ENEMY.radius) ** 2;
    for (const e of this.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.speed * dt;
      e.y += (dy / d) * e.speed * dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (dx * dx + dy * dy < touch) p.hp -= ENEMY.contactDps * dt;
    }
    this.separateEnemies();

    // 武器と弾
    this.weapon.update(dt, p, this.enemies, this.bullets);
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e) || b.pierceLeft < 0) continue;
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 < (ENEMY.radius + b.radius) ** 2) {
          b.hit.add(e);
          b.pierceLeft -= 1;
          this.damageEnemy(e, b.damage);
        }
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.pierceLeft >= 0);
    this.enemies = this.enemies.filter((e) => !e.dead);

    this.collectGems(dt);

    if (p.hp <= 0) this.finish(false);
    else if (this.elapsed >= RUN_SECONDS) this.finish(true);
  }

  private spawn(dt: number): void {
    const t = Math.min(1, this.elapsed / RUN_SECONDS);
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = lerp(SPAWN.intervalStart, SPAWN.intervalEnd, t);

    const minutes = this.elapsed / 60;
    const hp = ENEMY.baseHp + ENEMY.hpPerMinute * minutes;
    const speed = ENEMY.baseSpeed + ENEMY.speedPerMinute * minutes;
    const batch = Math.round(lerp(SPAWN.batchStart, SPAWN.batchEnd, t));
    // 画面の対角線の半分より外側の円周上に湧かせる
    const cam = this.cameras.main;
    const r = Math.hypot(cam.width, cam.height) / 2 + 40;

    for (let i = 0; i < batch && this.enemies.length < ENEMY.maxAlive; i++) {
      const a = Math.random() * Math.PI * 2;
      this.enemies.push({
        x: this.player.x + Math.cos(a) * r,
        y: this.player.y + Math.sin(a) * r,
        hp, maxHp: hp, speed,
        hitFlash: 0,
        dead: false,
      });
    }
  }

  // 敵同士が完全に重ならないよう軽く押し合う（近傍のみ・簡易）
  private separateEnemies(): void {
    const min = ENEMY.radius * 2;
    const cell = min;
    const grid = new Map<string, Enemy[]>();
    for (const e of this.enemies) {
      const k = `${Math.floor(e.x / cell)},${Math.floor(e.y / cell)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(e);
    }
    for (const e of this.enemies) {
      const cx = Math.floor(e.x / cell);
      const cy = Math.floor(e.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (const o of grid.get(`${cx + ox},${cy + oy}`) ?? []) {
            if (o === e) continue;
            const dx = e.x - o.x;
            const dy = e.y - o.y;
            const d = Math.hypot(dx, dy);
            if (d > 0 && d < min) {
              const push = (min - d) * 0.25;
              e.x += (dx / d) * push;
              e.y += (dy / d) * push;
            }
          }
        }
      }
    }
  }

  private damageEnemy(e: Enemy, dmg: number): void {
    e.hp -= dmg;
    e.hitFlash = 0.08;
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      this.kills += 1;
      this.gems.push({ x: e.x, y: e.y, value: XP.gemValue, magnet: false });
    }
  }

  private collectGems(dt: number): void {
    const p = this.player;
    this.gems = this.gems.filter((gem) => {
      const dx = p.x - gem.x;
      const dy = p.y - gem.y;
      const d = Math.hypot(dx, dy);
      if (d < PLAYER.collectRadius) {
        this.gainXp(gem.value);
        return false;
      }
      if (d < PLAYER.pickupRadius) gem.magnet = true;
      if (gem.magnet) {
        gem.x += (dx / d) * XP.gemSpeed * dt;
        gem.y += (dy / d) * XP.gemSpeed * dt;
      }
      return true;
    });
  }

  private gainXp(v: number): void {
    this.xp += v;
    while (this.xp >= XP.toNext(this.level)) {
      this.xp -= XP.toNext(this.level);
      this.level += 1;
      this.pendingLevelUps += 1;
    }
  }

  // 溜まったレベルアップを1回ずつ処理する。処理中はゲームを止める。
  private async runLevelUps(): Promise<void> {
    this.paused = true;
    clearKeys();
    while (this.pendingLevelUps > 0) {
      const word = await askWord();
      this.pendingLevelUps -= 1;
      // フェーズ1：言葉はまだ武器にならない。固定武器を強化するだけ。
      console.log("[levelup] word:", word);
      this.weapon.level += 1;
    }
    this.paused = false;
  }

  private finish(cleared: boolean): void {
    this.ended = true;
    const detail = `Lv ${this.level} ／ 撃破 ${this.kills} ／ 生存 ${Math.floor(this.elapsed)} 秒`;
    showResult(cleared, detail, () => this.scene.restart());
  }

  private draw(): void {
    const g = this.g;
    const cam = this.cameras.main;
    g.clear();

    // 背景グリッド（移動していることが分かるように）
    const step = 64;
    const left = cam.worldView.x;
    const top = cam.worldView.y;
    g.lineStyle(1, 0x2a2f3d, 1);
    for (let x = Math.floor(left / step) * step; x < left + cam.width; x += step) {
      g.lineBetween(x, top, x, top + cam.height);
    }
    for (let y = Math.floor(top / step) * step; y < top + cam.height; y += step) {
      g.lineBetween(left, y, left + cam.width, y);
    }

    g.fillStyle(0x44ddff, 1);
    for (const gem of this.gems) g.fillRect(gem.x - 3, gem.y - 3, 6, 6);

    for (const e of this.enemies) {
      g.fillStyle(e.hitFlash > 0 ? 0xffffff : 0xb84a4a, 1);
      g.fillCircle(e.x, e.y, ENEMY.radius);
    }

    g.fillStyle(0xffe066, 1);
    for (const b of this.bullets) g.fillCircle(b.x, b.y, b.radius);

    g.fillStyle(0x6fd06f, 1);
    g.fillCircle(this.player.x, this.player.y, PLAYER.radius);
  }
}
