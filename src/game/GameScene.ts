import Phaser from "phaser";
import { BOSS_KNOCKBACK, BOSSES, EFFECTS, ENEMY, ENEMY_KINDS, PLAYER, RUN_SECONDS, SPAWN, VIEW, WEAPON_SLOTS, XP } from "../config";
import { ON_HIT_LABEL, showAreaName, showMaxLevelToast, showResult, showUpgradeToast, showWeaponToast, updateHud } from "../ui/hud";
import { showAwakening } from "../ui/awakenModal";
import { applyAwakening, generateAwakening } from "../weapons/awaken";
import { askLevelUp, askUpgrade } from "../ui/levelUpModal";
import { uiPause } from "../ui/pause";
import { DamageNumbers } from "./damageNumbers";
import { CharacterLayer } from "./characters";
import { Stage } from "./stage";
import type { Biome } from "./stageLayout";
import { gameSpeed } from "./speed";
import { generateWeapon, STARTER_WEAPON } from "../weapons/generator";
import type { GenerateResult } from "../weapons/generator";
import { getGeneratorDeps } from "../weapons/deps";
import { normalizeForCache } from "../weapons/mock";
import { createWeapon, nearestEnemies, stepBullets, Weapon } from "../weapons/runtime";
import type { CombatContext, LevelStats } from "../weapons/runtime";
import { clearKeys, moveVector } from "./keyboard";
import type { Bullet, Enemy, Gem } from "./types";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// 画面が小さい（スマホ）ときはカメラを引き、PC とほぼ同じ広さのワールドが見えるようにする
function viewZoom(w: number, h: number): number {
  return Math.min(1, Math.sqrt((w * h) / VIEW.refArea), Math.min(w, h) / VIEW.minShortSide);
}

export class GameScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;

  private player = { x: 0, y: 0, hp: PLAYER.maxHp };
  private healBudget = EFFECTS.healCapPerSec; // 回復の上限（毎秒この量まで貯まり、回復で減る）
  private enemies: Enemy[] = [];
  private gems: Gem[] = [];
  private weapons: Weapon[] = [];
  private shards: Bullet[] = []; // split で飛び散る破片
  private chainFx: { x1: number; y1: number; x2: number; y2: number; life: number }[] = [];
  private ctx!: CombatContext;
  private damageNumbers!: DamageNumbers;
  private stage!: Stage;
  private chars!: CharacterLayer;
  private moving = false;
  private facingLeft = false;
  private stats = new Map<object, { damage: number; kills: number }>(); // 武器ごとの与ダメージ・撃破数

  private elapsed = 0;
  private spawnTimer = 0;
  private nextBoss = 0; // 次に出すボスの番号（BOSSES の添字）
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
    this.healBudget = EFFECTS.healCapPerSec;
    this.enemies = [];
    this.gems = [];
    this.weapons = [createWeapon(STARTER_WEAPON)];
    this.shards = [];
    this.chainFx = [];
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.nextBoss = 0;
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.pendingLevelUps = 0;
    this.paused = false;
    this.ended = false;
    this.damageNumbers = new DamageNumbers(this);
    this.stats = new Map();

    const scene = this;
    this.ctx = {
      get player() { return scene.player; },
      get enemies() { return scene.enemies; },
      hit: (e, dmg, w) => this.hitWithEffects(e, dmg, w),
    };

    this.stage = new Stage(this);
    this.chars = new CharacterLayer(this);
    this.moving = false;
    this.facingLeft = false;
    this.g = this.add.graphics();
    this.cameras.main.centerOn(0, 0);
    // 画面全体を少し暗く、彩度を落として重厚な色味にする（WebGL のときだけ。Canvas では素の色のまま）
    const grade = this.cameras.main.postFX?.addColorMatrix();
    grade?.saturate(-0.22);
    grade?.brightness(0.82, true);
  }

  update(_time: number, deltaMs: number): void {
    // タブ復帰時などの大きな delta で敵がワープしないよう上限を設ける
    const dt = Math.min(deltaMs / 1000, 0.05);

    // テスト用の速度倍率ぶんステップを進める。レベルアップや終了で止まったらそこでやめる
    for (let i = 0; i < gameSpeed(); i++) {
      if (this.paused || this.ended || uiPause.active) break;
      this.step(dt);
      if (this.pendingLevelUps > 0 && !this.ended) {
        void this.runLevelUps();
        break;
      }
    }

    const cam = this.cameras.main;
    cam.setZoom(viewZoom(cam.width, cam.height));
    cam.centerOn(this.player.x, this.player.y);
    this.draw();
    updateHud({
      hp: this.player.hp,
      maxHp: PLAYER.maxHp,
      elapsed: this.elapsed,
      runSeconds: RUN_SECONDS,
      level: this.level,
      xp: this.xp,
      xpToNext: XP.toNext(this.level),
      weapons: this.weapons.map((w) => ({ name: `${w.awakened ? "★" : ""}${w.spec.name}`, level: w.level })),
      boss: this.bossState(),
    });
  }

  private step(dt: number): void {
    this.elapsed += dt;
    const p = this.player;

    // 移動
    const mv = moveVector();
    p.x += mv.x * PLAYER.speed * dt;
    p.y += mv.y * PLAYER.speed * dt;
    this.moving = mv.x !== 0 || mv.y !== 0;
    if (mv.x !== 0) this.facingLeft = mv.x < 0;

    this.spawn(dt);

    // 敵の移動・状態異常・接触ダメージ
    for (const e of this.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = e.slowTimer > 0 ? e.speed * EFFECTS.slowFactor : e.speed;
      e.x += (dx / d) * speed * dt;
      e.y += (dy / d) * speed * dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        this.damageEnemy(e, e.burnDps * dt, false, e.burnSource);
      }
      if (dx * dx + dy * dy < (PLAYER.radius + e.radius) ** 2) p.hp -= e.contactDps * dt;
    }
    this.separateEnemies();

    // 自動回復（効果を持つ武器の数だけ）
    this.healBudget = Math.min(EFFECTS.healCapPerSec, this.healBudget + EFFECTS.healCapPerSec * dt);
    const regens = this.weapons.filter((w) => w.spec.onHit.includes("regen")).length;
    if (regens > 0) this.heal(EFFECTS.regenPerSec * regens * dt);

    // 武器
    for (const w of this.weapons) w.update(dt, this.ctx);
    this.shards = stepBullets(this.shards, dt, this.ctx, null, (e, dmg, b) => this.damageEnemy(e, dmg, true, b.source));
    this.damageNumbers.update(dt);
    for (const c of this.chainFx) c.life -= dt;
    this.chainFx = this.chainFx.filter((c) => c.life > 0);
    this.enemies = this.enemies.filter((e) => !e.dead);

    this.collectGems(dt);

    if (p.hp <= 0) this.finish(false);
    else if (this.elapsed >= RUN_SECONDS) this.finish(true);
  }

  // 画面上部の HP バーに出すボス（いちばん新しく出たもの）
  private bossState(): { name: string; hp: number; maxHp: number } | null {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.boss && !e.dead) return { name: e.boss, hp: e.hp, maxHp: e.maxHp };
    }
    return null;
  }

  private spawn(dt: number): void {
    const minutes = this.elapsed / 60;
    const baseHp = ENEMY.baseHp + ENEMY.hpPerMinute * minutes + ENEMY.hpPerMinuteSq * minutes * minutes;
    const baseSpeed = ENEMY.baseSpeed + ENEMY.speedPerMinute * minutes;
    // 画面の対角線の半分より外側の円周上に湧かせる
    const cam = this.cameras.main;
    const r = Math.hypot(cam.worldView.width, cam.worldView.height) / 2 + 40;
    const around = () => {
      const a = Math.random() * Math.PI * 2;
      return { x: this.player.x + Math.cos(a) * r, y: this.player.y + Math.sin(a) * r };
    };

    // ボス：決まった時刻に1体だけ
    const boss = BOSSES[this.nextBoss];
    if (boss && this.elapsed >= boss.at) {
      this.nextBoss += 1;
      this.enemies.push(this.makeEnemy(around(), boss.sprite, boss.size, boss.hp, baseSpeed * boss.speed, boss.xp, boss.contactDps, boss.name));
      showAreaName(`${boss.name}が現れた`);
    }

    const t = Math.min(1, this.elapsed / RUN_SECONDS);
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = lerp(SPAWN.intervalStart, SPAWN.intervalEnd, t);

    const batch = Math.round(lerp(SPAWN.batchStart, SPAWN.batchEnd, t));
    const k = ENEMY_KINDS[Math.min(ENEMY_KINDS.length - 1, Math.floor(minutes))];
    for (let i = 0; i < batch && this.enemies.length < ENEMY.maxAlive; i++) {
      this.enemies.push(this.makeEnemy(around(), k.sprite, k.size, baseHp * k.hp, baseSpeed * k.speed, k.xp, ENEMY.contactDps));
    }
  }

  private makeEnemy(at: { x: number; y: number }, sprite: string, size: number, hp: number, speed: number, xp: number, contactDps: number, boss?: string): Enemy {
    return {
      ...at,
      hp, maxHp: hp, speed,
      hitFlash: 0,
      dead: false,
      slowTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      sprite, size, radius: ENEMY.radius * size, xp, contactDps, boss,
      phase: Math.random(),
    };
  }

  // 敵同士が完全に重ならないよう軽く押し合う（近傍のみ・簡易）
  private separateEnemies(): void {
    const cell = ENEMY.radius * 2 * Math.max(...ENEMY_KINDS.map((k) => k.size));
    const grid = new Map<string, Enemy[]>();
    for (const e of this.enemies) {
      if (e.boss) continue;
      const k = `${Math.floor(e.x / cell)},${Math.floor(e.y / cell)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(e);
    }
    for (const e of this.enemies) {
      if (e.boss) continue;
      const cx = Math.floor(e.x / cell);
      const cy = Math.floor(e.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (const o of grid.get(`${cx + ox},${cy + oy}`) ?? []) {
            if (o === e) continue;
            const dx = e.x - o.x;
            const dy = e.y - o.y;
            const d = Math.hypot(dx, dy);
            const min = e.radius + o.radius;
            if (d > 0 && d < min) {
              const push = (min - d) * 0.25;
              e.x += (dx / d) * push;
              e.y += (dy / d) * push;
            }
          }
        }
      }
    }
    // ボスは周りの敵を押しのける（ボス自身は押されない）
    for (const b of this.enemies) {
      if (!b.boss) continue;
      for (const e of this.enemies) {
        if (e === b) continue;
        const dx = e.x - b.x;
        const dy = e.y - b.y;
        const d = Math.hypot(dx, dy);
        const min = e.radius + b.radius;
        if (d > 0 && d < min) {
          e.x += (dx / d) * (min - d) * 0.5;
          e.y += (dy / d) * (min - d) * 0.5;
        }
      }
    }
  }

  // 武器による命中。onHit 効果を適用する。
  private hitWithEffects(e: Enemy, dmg: number, w: Weapon): void {
    const fx = w.spec.onHit;
    if (fx.includes("slow")) e.slowTimer = EFFECTS.slowSeconds;
    if (fx.includes("burn")) {
      e.burnTimer = EFFECTS.burnSeconds;
      e.burnDps = Math.max(e.burnDps, dmg * EFFECTS.burnDpsRatio);
      e.burnSource = w;
    }
    if (fx.includes("knockback")) {
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const d = Math.hypot(dx, dy) || 1;
      const kb = EFFECTS.knockback * (e.boss ? BOSS_KNOCKBACK : 1);
      e.x += (dx / d) * kb;
      e.y += (dy / d) * kb;
    }
    const hpBefore = e.hp;
    const killed = this.damageEnemy(e, dmg, true, w);
    if (fx.includes("lifesteal")) this.heal(Math.min(dmg, Math.max(0, hpBefore)) * EFFECTS.lifestealRatio);

    if (fx.includes("chain")) {
      // 近くの別の敵1体に連鎖（連鎖先ではさらに連鎖しない）
      const next = nearestEnemies(e, this.enemies, 2, EFFECTS.chainRange).find((o) => o !== e);
      if (next) {
        this.chainFx.push({ x1: e.x, y1: e.y, x2: next.x, y2: next.y, life: 0.12 });
        this.damageEnemy(next, dmg * EFFECTS.chainRatio, true, w);
      }
    }
    if (fx.includes("split") && killed) {
      for (let i = 0; i < EFFECTS.splitCount; i++) {
        const a = Math.random() * Math.PI * 2;
        this.shards.push({
          x: e.x, y: e.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
          damage: dmg * EFFECTS.splitRatio, pierceLeft: 0, life: 0.6, radius: 3,
          color: w.color, hit: new Set([e]), source: w,
        });
      }
    }
  }

  // 主人公の回復。最大 HP と毎秒の上限を超えない
  private heal(amount: number): void {
    const p = this.player;
    const v = Math.min(amount, this.healBudget, PLAYER.maxHp - p.hp);
    if (v <= 0) return;
    p.hp += v;
    this.healBudget -= v;
  }

  // 戻り値：この一撃で倒したかどうか。flash=false（燃焼の継続ダメージ）は数字を出さない
  private damageEnemy(e: Enemy, dmg: number, flash = true, source?: object): boolean {
    if (e.dead) return false;
    const dealt = Math.min(dmg, e.hp); // 倒しきった分を超える「やりすぎ」は成績に数えない
    e.hp -= dmg;
    const st = source ? this.statOf(source) : null;
    if (st) st.damage += dealt;
    if (flash) {
      e.hitFlash = 0.08;
      this.damageNumbers.add(e.x, e.y, dmg, source instanceof Weapon ? source.rank : 3);
    }
    if (e.hp > 0) return false;
    e.dead = true;
    this.kills += 1;
    if (st) st.kills += 1;
    this.gems.push({ x: e.x, y: e.y, value: e.xp * XP.gemValue, magnet: false });
    return true;
  }

  private statOf(source: object) {
    let st = this.stats.get(source);
    if (!st) this.stats.set(source, (st = { damage: 0, kills: 0 }));
    return st;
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
      this.pendingLevelUps -= 1;
      const candidates = this.weapons.filter((w) => !w.maxed);
      const upgrades = candidates.map((w) => ({ name: w.spec.name, level: w.level }));

      if (this.weapons.length < WEAPON_SLOTS) {
        // 枠が空いていれば、新しい武器を作るか既存の武器を強化するかを選べる
        const choice = await askLevelUp(
          async (word, signal) => generateWeapon(word, await getGeneratorDeps(), { signal }),
          upgrades,
        );
        if (choice.kind === "new") await this.addGeneratedWeapon(choice.result);
        else await this.upgradeWeapon(candidates[choice.index]);
      } else {
        if (candidates.length === 0) continue; // 全武器が最大レベル
        const i = await askUpgrade(upgrades);
        await this.upgradeWeapon(candidates[i]);
      }
    }
    this.paused = false;
  }

  private async upgradeWeapon(w: Weapon): Promise<void> {
    if (w.maxed) {
      showMaxLevelToast(w.spec.name);
      return;
    }
    const before = w.levelStats(w.level);
    w.level += 1;
    if (w.maxed) await this.awakenWeapon(w, before);
    else showUpgradeToast(w.spec.name, w.level - 1, before, w.levelStats(w.level));
  }

  // 最大レベルに達したら覚醒する。名前・説明・追加効果は Claude が決める。
  private async awakenWeapon(w: Weapon, before: LevelStats): Promise<void> {
    const oldName = w.spec.name;
    const oldArea = w.spec.area;
    this.cameras.main.flash(600, 255, 211, 107);
    await showAwakening(oldName, async (signal) => {
      const r = await generateAwakening(w.spec, await getGeneratorDeps(), signal);
      console.log("[awaken]", r);
      w.awaken(applyAwakening(w.spec, r.awakening));
      const after = w.levelStats(w.level);
      const changes = [
        `威力 ${before.damage.toFixed(1)}→${after.damage.toFixed(1)}`,
        `間隔 ${before.cooldown.toFixed(2)}秒→${after.cooldown.toFixed(2)}秒`,
        ...(after.count !== before.count ? [`数 ${before.count}→${after.count}`] : []),
        `範囲 ${oldArea.toFixed(2)}→${w.spec.area.toFixed(2)}`,
        `新しい効果：${ON_HIT_LABEL[r.awakening.extraEffect]}`,
      ];
      const note =
        r.source === "fallback" ? `（${FALLBACK_LABEL[r.reason ?? "error"]}のため、決まった形の名前で覚醒しました）`
        : r.source === "mock" ? "（モック：Claude 未接続のため決まった形の名前です）"
        : undefined;
      return { name: w.spec.name, description: w.spec.description, changes, note };
    });
  }

  private async addGeneratedWeapon(result: GenerateResult): Promise<void> {
    const { spec } = result;
    console.log("[weapon]", result);

    // 同じ武器（同じキー）を既に持っていれば、その武器の強化にする
    const owned = this.weapons.find(
      (w) => w.spec.key === spec.key || normalizeForCache(w.spec.name) === normalizeForCache(spec.name),
    );
    if (owned) {
      await this.upgradeWeapon(owned);
      return;
    }
    this.weapons.push(createWeapon(spec));
    showWeaponToast(spec, sourceLabel(result));
  }

  private finish(cleared: boolean): void {
    this.ended = true;
    const detail = `Lv ${this.level} ／ 撃破 ${this.kills} ／ 生存 ${Math.floor(this.elapsed)} 秒`;
    const weaponStats = this.weapons.map((w) => ({
      name: `${w.awakened ? "★" : ""}${w.spec.name}`, rank: w.rank, level: w.level,
      damage: this.stats.get(w)?.damage ?? 0, kills: this.stats.get(w)?.kills ?? 0,
    }));
    showResult(cleared, detail, weaponStats, () => this.scene.restart());
  }

  private draw(): void {
    const g = this.g;
    const cam = this.cameras.main;
    g.clear();

    // 背景（草原と石畳の道）。centerOn 直後は worldView が未更新なので、ズームから見える範囲を計算する
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    const area = this.stage.update(this.player.x - vw / 2, this.player.y - vh / 2, vw, vh, this.player);
    if (area) showAreaName(AREA_NAME[area]);

    g.fillStyle(0x44ddff, 1);
    for (const gem of this.gems) {
      // 経験値が多い宝石ほど大きく、ボスの宝石は金色
      const half = gem.value >= 10 ? 7 : gem.value >= 2 ? 4 : 3;
      if (gem.value >= 10) g.fillStyle(0xffd24a, 1);
      g.fillRect(gem.x - half, gem.y - half, half * 2, half * 2);
      if (gem.value >= 10) g.fillStyle(0x44ddff, 1);
    }

    this.chars.draw(this.elapsed, this.player, this.moving, this.facingLeft, this.enemies);

    for (const w of this.weapons) w.draw(g, this.player);
    for (const s of this.shards) {
      g.fillStyle(s.color, 1);
      g.fillCircle(s.x, s.y, s.radius);
    }
    for (const c of this.chainFx) {
      g.lineStyle(2, 0xfff05a, 1);
      g.lineBetween(c.x1, c.y1, c.x2, c.y2);
    }

  }
}

const AREA_NAME: Record<Biome, string> = {
  meadow: "はじまりの草原",
  forest: "静かな森",
  ruins: "古の遺跡",
};

const FALLBACK_LABEL: Record<NonNullable<GenerateResult["reason"]>, string> = {
  timeout: "時間切れ",
  skipped: "スキップ",
  rate_limited: "回数上限",
  invalid: "生成失敗",
  inappropriate: "不適切な語",
  not_granted: "Claude未許可",
  error: "通信エラー",
};

function sourceLabel(r: GenerateResult): string {
  switch (r.source) {
    case "llm": return r.sharedKey ? "新しい武器（同じ意味の武器と同性能）" : "新しい武器";
    case "cache": return "新しい武器（キャッシュ）";
    case "mock": return "新しい武器（モック）";
    case "fallback": return `代替武器（${FALLBACK_LABEL[r.reason ?? "error"]}）`;
  }
}
