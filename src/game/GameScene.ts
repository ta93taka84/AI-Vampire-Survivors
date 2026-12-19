import Phaser from "phaser";
import { BOSS_CHARGE, BOSS_HIT, BOSSES, EFFECTS, ENEMY, ENEMY_KINDS, PLAYER, RECOVERY, RISK, RUN_SECONDS, SPAWN, VIEW, WEAPON_SLOTS, XP } from "../config";
import { showAreaName, showBrokenToast, showStartHint, showMaxLevelToast, showResult, showUpgradeToast, showWeaponToast, updateHud } from "../ui/hud";
import { showAwakening } from "../ui/awakenModal";
import { AWAKEN_BONUS, generateAwakening } from "../weapons/awaken";
import type { AwakenResult } from "../weapons/awaken";
import { askLevelUp, askUpgrade } from "../ui/levelUpModal";
import { uiPause } from "../ui/pause";
import { DamageNumbers } from "./damageNumbers";
import { CharacterLayer } from "./characters";
import { Stage } from "./stage";
import type { Biome } from "./stageLayout";
import { gameSpeed } from "./speed";
import { generateWeapon } from "../weapons/generator";
import type { GenerateResult } from "../weapons/generator";
import { getGeneratorDeps } from "../weapons/deps";
import { normalizeForCache } from "../weapons/mock";
import { MAX_LEVEL, Weapon } from "../weapons/runtime";
import { clock, loadRecords, saveRecord } from "./record";
import type { LevelStats } from "../weapons/runtime";
import type { World } from "../weapons/script/engine";
import { CircleLayer } from "./circles";
import { GlyphLayer } from "./glyphs";
import { clearKeys, moveVector } from "./keyboard";
import { moveEnemy, stepMarks, weakness } from "./marks";
import type { Enemy, Gem } from "./types";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// 画面が小さい（スマホ）ときはカメラを引き、PC とほぼ同じ広さのワールドが見えるようにする
function viewZoom(w: number, h: number): number {
  return Math.min(1, Math.sqrt((w * h) / VIEW.refArea), Math.min(w, h) / VIEW.minShortSide);
}

export class GameScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private warnG!: Phaser.GameObjects.Graphics; // ボスの突進の予告（武器の場より上に描く）
  private slowTime = 0; // 重い端末を見分ける：フレームの平均を測る残り時間
  private slowSum = 0;
  private slowN = 0;
  private slowRecheckAt = 0; // 敵と弾が増えた後半にもう一度測る時刻（経過秒。0 は測らない）

  private player = { x: 0, y: 0, hp: PLAYER.maxHp };
  private healBudget = EFFECTS.healCapPerSec; // 回復の上限（毎秒この量まで貯まり、回復で減る）
  private enemies: Enemy[] = [];
  private gems: Gem[] = [];
  private weapons: Weapon[] = [];
  private world!: World;
  private glyphs!: GlyphLayer;
  private circles!: CircleLayer;
  private nextEnemyId = 1;
  private dirX = 0; // 最後に動いた向き（武器のコードが読む）
  private dirY = 1;
  private damageNumbers!: DamageNumbers;
  private stage!: Stage;
  private chars!: CharacterLayer;
  private moving = false;
  private facingLeft = false;
  private stats = new Map<object, { damage: number; kills: number }>(); // 武器ごとの与ダメージ・撃破数

  private elapsed = 0;
  private spawnTimer = 0;
  private nextBoss = 0; // 次に出すボスの番号（BOSSES の添字）
  private spawnPause = 0; // ボスが出た直後、通常の敵を湧かせない残り秒数
  private bossHitCd = 0; // ボスに当たったあとの無敵の残り秒数
  private charge: { state: "walk" | "wind" | "dash"; t: number; dx: number; dy: number } = { state: "walk", t: 0, dx: 0, dy: 0 };
  private lastBossKill = -999; // 最後にボスを倒した時刻
  private killedBosses: string[] = [];
  private lastHurtBy = ""; // 死因の表示用（最後にダメージを受けた相手）
  private sepGrid = new Map<number, Enemy[]>(); // separateEnemies の近傍表（使い回す）
  private stillTime = 0; // 立ち止まっている秒数
  private hurtFlash = 0; // 被弾の表示（主人公を赤く染める）の残り秒数
  private bossKills = 0;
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
    for (const w of this.weapons) w.dispose(); // やり直しのとき、前の箱を片付ける
    // 最初の武器もプレイヤーが言葉から作る（開始してすぐ入力画面を出す）
    this.weapons = [];
    for (const pre of this.prefetched.values()) pre.ctl.abort(); // やり直し：前の回の先取りは止める
    this.prefetched.clear();
    this.lastUpgraded = null;
    this.nextEnemyId = 1;
    this.dirX = 0;
    this.dirY = 1;
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.nextBoss = 0;
    this.spawnPause = 0;
    this.bossHitCd = 0;
    this.charge = { state: "walk", t: 0, dx: 0, dy: 0 };
    this.lastBossKill = -999;
    this.killedBosses = [];
    this.lastHurtBy = "";
    this.stillTime = 0;
    this.bossKills = 0;
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.pendingLevelUps = 1; // 最初の武器を作る入力画面
    this.paused = false;
    this.ended = false;
    this.damageNumbers = new DamageNumbers(this);
    this.stats = new Map();

    const scene = this;
    const playerView = {
      get x() { return scene.player.x; },
      get y() { return scene.player.y; },
      get hp() { return scene.player.hp; },
      maxHp: PLAYER.maxHp,
    };
    this.world = {
      player: playerView as World["player"],
      get moving() { return scene.moving; },
      get dirX() { return scene.dirX; },
      get dirY() { return scene.dirY; },
      get time() { return scene.elapsed; },
      get enemies() { return scene.enemies; },
      damage: (e, amount, flash, src) => this.damageEnemy(e, amount * weakness(e), flash, src),
      heal: (n) => this.heal(n),
      pay: (n) => {
        // 代償：HP を払う。最大 HP の一定割合より下では払わない（払い続けて瀕死に張り付かないように）
        const floor = PLAYER.maxHp * (this.weapons.length < 2 ? RISK.payFloorFirst : RISK.payFloor);
        const p = this.player;
        const near = this.enemies.some((e) => !e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < RISK.payNear ** 2);
        if (near && p.hp > floor) p.hp = Math.max(floor, p.hp - n);
      },
      objectCount: () => this.weapons.reduce((sum, w) => sum + w.objectCount, 0),
    };
    this.glyphs = new GlyphLayer(this);

    this.stage = new Stage(this);
    this.chars = new CharacterLayer(this);
    this.moving = false;
    this.facingLeft = false;
    this.g = this.add.graphics();
    this.circles = new CircleLayer(this); // g の後に作る（同じ深さで g より上に描く）
    this.warnG = this.add.graphics().setDepth(5);
    this.slowTime = 2;
    this.slowSum = 0;
    this.slowN = 0;
    this.slowRecheckAt = 150;
    this.cameras.main.centerOn(0, 0);
    // 画面全体を少し暗く、彩度を落として重厚な色味にする（WebGL のときだけ。Canvas では素の色のまま）
    const grade = this.cameras.main.postFX?.addColorMatrix();
    grade?.saturate(-0.22);
    grade?.brightness(0.82, true);
  }

  update(_time: number, deltaMs: number): void {
    // タブ復帰時などの大きな delta で敵がワープしないよう上限を設ける
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.watchSlow(deltaMs);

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
      payFloor: this.weapons.length < 2 ? RISK.payFloorFirst : RISK.payFloor,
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
    this.stillTime = this.moving ? 0 : this.stillTime + dt;
    const chase = this.stillTime > RISK.stillAfter ? RISK.stillSpeedUp : 1;
    if (mv.x !== 0) this.facingLeft = mv.x < 0;
    if (this.moving) {
      const m = Math.hypot(mv.x, mv.y) || 1;
      this.dirX = mv.x / m;
      this.dirY = mv.y / m;
    }

    this.spawn(dt);

    // 敵の移動・状態（武器が付けた印）・接触ダメージ
    let hurt = 0;
    let crowd = 0; // 触れている通常の敵の数
    this.bossHitCd = Math.max(0, this.bossHitCd - dt);
    for (const e of this.enemies) {
      stepMarks(e, dt, (en, amount, src) => this.damageEnemy(en, amount * weakness(en), false, src));
      if (e.dead) continue;
      if (e.boss) this.moveBoss(e, dt, chase);
      else moveEnemy(e, p, dt, e.speed * chase);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= (PLAYER.radius + e.radius) ** 2) continue;
      if (!e.boss) {
        // 武器が1本だけの間は、どの武器が出ても序盤で詰まないよう接触ダメージを半分にする
        if (crowd++ < RISK.contactMax) hurt += e.contactDps * dt * (this.weapons.length < 2 ? RISK.firstWeaponContact : 1);
        this.lastHurtBy = "敵の群れ";
      } else if (this.bossHitCd <= 0) {
        hurt += e.contactDps * BOSS_HIT.damageRate;
        this.bossHitCd = BOSS_HIT.invincible;
        this.lastHurtBy = e.boss;
        const d = Math.sqrt(d2) || 1;
        p.x += (dx / d) * BOSS_HIT.knockback;
        p.y += (dy / d) * BOSS_HIT.knockback;
        if (!REDUCED_MOTION) this.cameras.main.shake(120, 0.006);
      }
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (hurt > 0) {
      p.hp -= hurt;
      this.hurtFlash = 0.12;
      for (const w of this.weapons) w.onHurt(hurt);
    }
    this.separateEnemies();

    // 回復の上限（毎秒この量まで貯まる）
    this.healBudget = Math.min(EFFECTS.healCapPerSec, this.healBudget + EFFECTS.healCapPerSec * dt);

    // 武器（コードが重すぎる・壊れた武器は止まる。止まったら一度だけ知らせる）
    for (const w of this.weapons) {
      const wasBroken = w.broken;
      w.update(dt, this.world);
      if (!wasBroken && w.broken) {
        console.warn("[weapon broken]", w.spec.name, w.broken);
        showBrokenToast(w.spec.name, w.broken);
      }
    }
    this.damageNumbers.update(dt);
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

  // 遊び始めの2秒（一時停止中は数えない）のフレームの平均が 33ms を超える端末では、画面全体の色調の効果を外す（塗りの3割を占める）
  // 開始直後は一番軽いので、敵と弾が増えた 2:30 にもう一度2秒測る（後半だけ重くなる端末のため）
  private watchSlow(deltaMs: number): void {
    if (this.slowTime <= 0 && this.slowRecheckAt > 0 && this.elapsed >= this.slowRecheckAt) {
      this.slowRecheckAt = 0;
      if (this.cameras.main.postFX?.list.length) {
        this.slowTime = 2;
        this.slowSum = 0;
        this.slowN = 0;
      }
    }
    if (this.slowTime <= 0 || this.paused || uiPause.active || deltaMs > 250) return;
    this.slowTime -= deltaMs / 1000;
    this.slowSum += deltaMs;
    this.slowN += 1;
    if (this.slowTime <= 0 && this.slowSum / this.slowN > 33) {
      this.cameras.main.postFX?.clear();
      console.info("[perf] 重い端末のため色調の効果を外した", Math.round(this.slowSum / this.slowN), "ms");
    }
  }

  // ボスは歩く→止まって狙う（赤い線）→まっすぐ走る、を繰り返す。止める状態が付いている間は走らない
  private moveBoss(e: Enemy, dt: number, chase: number): void {
    const c = this.charge;
    const p = this.player;
    c.t += dt;
    // 止める・逃げる印が付いている間は突進しない（遅くする・引く・押すは突進中も効く）
    const stopped = e.marks.some((m) => m.kind === "stop" || m.kind === "flee");
    if (c.state === "walk") {
      moveEnemy(e, p, dt, e.speed * chase);
      const d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
      const reach = e.speed * BOSS_CHARGE.speedMul * BOSS_CHARGE.dash + e.radius;
      // 届かない遠くからは予告しない（届く距離の1.3倍まで近づいたら狙う）
      const every = this.stillTime > RISK.stillAfter ? BOSS_CHARGE.everyStill : BOSS_CHARGE.every;
      if (c.t >= every && !stopped && d <= reach * 1.3) {
        this.charge = { state: "wind", t: 0, dx: (p.x - e.x) / d, dy: (p.y - e.y) / d };
      }
    } else if (c.state === "wind") {
      if (c.t >= BOSS_CHARGE.windup) this.charge = { ...c, state: "dash", t: 0 };
    } else {
      // 突進の向きの遠くを目指して動かす（moveEnemy の中で遅くする・引く・押すの印が効く）
      if (!stopped) moveEnemy(e, { x: e.x + c.dx * 1e4, y: e.y + c.dy * 1e4 }, dt, e.speed * BOSS_CHARGE.speedMul);
      if (c.t >= BOSS_CHARGE.dash || stopped) this.charge = { state: "walk", t: 0, dx: 0, dy: 0 };
    }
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

    // ボス：決まった時刻に1体だけ。前のボスが生きている間・倒してすぐは出さない（2体が重ならないように）
    const boss = BOSSES[this.nextBoss];
    let prevBoss = this.enemies.find((e) => e.boss && !e.dead);
    // 前のボスを倒すのが遅れても、次のボスは出る（最後のドラゴンが残り数秒に出て、遅い人ほど楽になるのを防ぐ）
    if (prevBoss && boss && this.elapsed >= boss.at + BOSS_CHARGE.overdue) {
      prevBoss.dead = true; // 倒したのではないので、宝石・回復・撃破数はなし
      showAreaName(`${prevBoss.boss}は去っていった`, true);
      prevBoss = undefined;
      this.lastBossKill = -999;
    }
    const bossAlive = !!prevBoss;
    if (boss && this.elapsed >= boss.at && !bossAlive && this.elapsed - this.lastBossKill >= BOSS_CHARGE.minGap) {
      this.nextBoss += 1;
      this.charge = { state: "walk", t: 0, dx: 0, dy: 0 };
      // 画面の端のすぐ外に出す（遠すぎると、一騎打ちの時間の半分が歩きになる）
      const a = Math.random() * Math.PI * 2;
      const near = { x: this.player.x + Math.cos(a) * r * 0.7, y: this.player.y + Math.sin(a) * r * 0.7 };
      this.enemies.push(this.makeEnemy(near, boss.sprite, boss.size, boss.hp, baseSpeed * boss.speed, boss.xp, boss.contactDps, boss.name));
      showAreaName(`${boss.name}が現れた`, true);
      this.spawnPause = "pause" in boss ? boss.pause : SPAWN.bossPause; // 最後のドラゴンは長めに一騎打ちにする
    }
    if (this.spawnPause > 0) {
      this.spawnPause -= dt;
      return;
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
      id: this.nextEnemyId++,
      hp, maxHp: hp, speed,
      hitFlash: 0,
      dead: false,
      marks: [],
      sprite, size, radius: ENEMY.radius * size, xp, contactDps, boss,
      phase: Math.random(),
    };
  }

  // 敵同士が完全に重ならないよう軽く押し合う（近傍のみ・簡易）
  private separateEnemies(): void {
    const cell = ENEMY.radius * 2 * Math.max(...ENEMY_KINDS.map((k) => k.size));
    // 数値のキーで表を使い回す（毎回文字列の表を作るとごみが多く重い）
    const grid = this.sepGrid;
    // 前の回に使ったマスだけ空にする（動き回って溜まった空のマスを毎回すべて回ると重い。2026-12-19 の測定で後半3千マス超）
    if (grid.size > this.enemies.length * 4 + 64) grid.clear();
    else for (const list of grid.values()) list.length = 0;
    const keyOf = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
    for (const e of this.enemies) {
      if (e.boss) continue;
      const k = keyOf(Math.floor(e.x / cell), Math.floor(e.y / cell));
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(e);
    }
    for (const e of this.enemies) {
      if (e.boss) continue;
      const cx = Math.floor(e.x / cell);
      const cy = Math.floor(e.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const list = grid.get(keyOf(cx + ox, cy + oy));
          if (!list) continue;
          for (const o of list) {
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

  // 主人公の回復。最大 HP と毎秒の上限を超えない
  private heal(amount: number): void {
    const p = this.player;
    const v = Math.min(amount, this.healBudget, PLAYER.maxHp - p.hp);
    if (v <= 0) return;
    p.hp += v;
    this.healBudget -= v;
  }

  // 戻り値：この一撃で倒したかどうか。flash=false（継続ダメージ・場の削り）は数字を出さない
  private damageEnemy(e: Enemy, dmg: number, flash = true, source?: object): boolean {
    if (e.dead) return false;
    const dealt = Math.min(dmg, e.hp); // 倒しきった分を超える「やりすぎ」は成績に数えない
    e.hp -= dmg;
    const st = source ? this.statOf(source) : null;
    if (st) st.damage += dealt;
    if (flash) {
      e.hitFlash = 0.08;
      this.damageNumbers.add(e.x, e.y, dmg, source instanceof Weapon && source.awakened);
    }
    if (e.hp > 0) return false;
    e.dead = true;
    this.kills += 1;
    if (st) st.kills += 1;
    // 倒した武器と、この敵に印を付けていた武器に知らせる（別の武器が倒しても印の反応が起きるように）
    for (const w of this.weapons) if (w === source || e.marks.some((m) => m.source === w)) w.notifyKill(e, this.player);
    this.gems.push({ x: e.x, y: e.y, value: e.xp * XP.gemValue, magnet: false });
    if (e.boss) {
      this.player.hp = Math.min(PLAYER.maxHp, this.player.hp + RECOVERY.bossKill);
      this.bossKills += 1;
      this.killedBosses.push(e.boss);
      this.lastBossKill = this.elapsed;
      showAreaName(`${e.boss}を倒した\nHP\u00a0+${RECOVERY.bossKill}`, true);
      if (!REDUCED_MOTION) this.cameras.main.flash(200, 255, 230, 160);
    }
    return true;
  }

  private statOf(source: object) {
    let st = this.stats.get(source);
    if (!st) this.stats.set(source, (st = { damage: 0, kills: 0 }));
    return st;
  }

  private collectGems(dt: number): void {
    const p = this.player;
    // ジェムが溜まりすぎたら、古いものを一番近いジェムに足して大きなジェムにする（拾いに行く価値のある的にする）
    while (this.gems.length > RISK.gemMax) {
      const old = this.gems.shift()!;
      let best = this.gems[0];
      let bd = Infinity;
      for (const g of this.gems) {
        const d = (g.x - old.x) ** 2 + (g.y - old.y) ** 2;
        if (d < bd) { bd = d; best = g; }
      }
      best.value += old.value;
    }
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
      this.player.hp = Math.min(PLAYER.maxHp, this.player.hp + RECOVERY.perLevelUp);
    }
  }

  // 溜まったレベルアップを1回ずつ処理する。処理中はゲームを止める。
  private async runLevelUps(): Promise<void> {
    this.paused = true;
    clearKeys();
    while (this.pendingLevelUps > 0) {
      this.pendingLevelUps -= 1;
      const first = this.weapons.length === 0;
      const candidates = this.weapons.filter((w) => !w.maxed);
      // 選ぶ前に伸びが分かるよう、次のレベルの数値を添える
      const total = this.weapons.reduce((sum, w) => sum + (this.stats.get(w)?.damage ?? 0), 0);
      const upgrades = candidates.map((w) => {
        const now = w.levelStats(w.level);
        const next = w.levelStats(w.level + 1, w.level + 1 >= MAX_LEVEL || w.awakened);
        const detail = `威力 ${now.damage.toFixed(1)}→${next.damage.toFixed(1)} ／ 間隔 ${now.cooldown.toFixed(2)}→${next.cooldown.toFixed(2)}秒`;
        // どの武器が効いているか分かるよう、これまでの与ダメージの割合も出す
        const share = total > 0 ? Math.round(((this.stats.get(w)?.damage ?? 0) / total) * 100) : 0;
        const d = `${detail} ／ 与ダメージ\u00a0${share}%`;
        return { name: w.spec.name, level: w.level, detail: w.level + 1 >= MAX_LEVEL ? `${d}・覚醒：威力+${Math.round((AWAKEN_BONUS.damage - 1) * 100)}%、名前と動きが変わる` : d };
      });

      if (this.weapons.length < WEAPON_SLOTS) {
        // 枠が空いていれば、新しい武器を作るか既存の武器を強化するかを選べる
        const choice = await askLevelUp(
          async (word, signal, onStage) => {
            // 最初の武器は開始直後なので Claude の準備が間に合わないことがある。長めに待つ（スキップで打ち切れる）
            const deps = await Promise.race([
              getGeneratorDeps(first ? 15000 : 3000),
              new Promise<Awaited<ReturnType<typeof getGeneratorDeps>>>((r) => signal.addEventListener("abort", () => void getGeneratorDeps(0).then(r))),
            ]);
            return generateWeapon(word, deps, { signal, onStage });
          },
          upgrades,
          this.weapons.map((w) => ({ name: w.spec.name, maxed: w.maxed })),
          first ? { title: "最初の武器", lead: firstLead() } : undefined,
          (word) => void getGeneratorDeps(0).then((d) => d.store.getInput(normalizeForCache(word))),
        );
        if (choice.kind === "new") await this.addGeneratedWeapon(choice.result);
        else await this.upgradeWeapon(candidates[choice.index]);
        if (first) showStartHint();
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
    // 同じ武器を続けて強化している（1本を育てている）ときは Lv6 から先取りする（Lv7→Lv8 が Claude の応答より速く来るため）
    if (w.level === MAX_LEVEL - 1 || (w.level === MAX_LEVEL - 2 && this.lastUpgraded === w)) this.prefetchAwakening(w);
    this.lastUpgraded = w;
    if (w.maxed) await this.awakenWeapon(w, before);
    else showUpgradeToast(w.spec.name, w.level - 1, before, w.levelStats(w.level));
  }

  // 覚醒の先取り：Lv7 になった時点で覚醒の生成を裏で始め、Lv8 の覚醒画面の待ち（約10秒）をなくす。
  // Lv8 まで上げずに終わると Claude の1回分は使われないまま（作られた覚醒は保存され、同じ武器の次の覚醒で使われる）
  private prefetched = new Map<Weapon, { ctl: AbortController; result: Promise<AwakenResult> }>();
  private lastUpgraded: Weapon | null = null;

  private prefetchAwakening(w: Weapon): void {
    if (w.awakened || this.prefetched.has(w)) return;
    const ctl = new AbortController();
    const result = getGeneratorDeps().then((deps) => generateAwakening(w.ready, deps, ctl.signal));
    this.prefetched.set(w, { ctl, result });
  }

  // 最大レベルに達したら覚醒する。Claude がコードを進化させる（名前・説明・効果も）
  private async awakenWeapon(w: Weapon, before: LevelStats): Promise<void> {
    const oldName = w.spec.name;
    const oldEffect = w.spec.effect;
    const oldScale = w.ready.scale;
    if (!REDUCED_MOTION) this.cameras.main.flash(600, 255, 211, 107);
    await showAwakening(oldName, async (signal) => {
      const pre = this.prefetched.get(w);
      this.prefetched.delete(w);
      let r: AwakenResult;
      if (pre) {
        // スキップされたら先取りの生成を止める（代わりの覚醒になる）
        const onSkip = () => pre.ctl.abort();
        signal.addEventListener("abort", onSkip);
        r = await pre.result;
        signal.removeEventListener("abort", onSkip);
        // 先取りが一時的な理由で失敗していたら、覚醒画面でもう一度だけ聞く（通信エラー・時間切れ・回数制限、
        // または先取りの時点では Claude の準備がまだだった）。中身の不合格（invalid）は聞き直さない（さらに約20秒かかる）
        const transient = r.source === "fallback" && (r.reason === "error" || r.reason === "timeout" || r.reason === "rate_limited");
        if (!signal.aborted && (transient || r.source === "mock")) {
          const deps = await getGeneratorDeps();
          if (deps.sample) r = await generateAwakening(w.ready, deps, signal);
        }
      } else {
        r = await generateAwakening(w.ready, await getGeneratorDeps(), signal);
      }
      console.log("[awaken]", r);
      w.awaken(r.weapon);
      const after = w.levelStats(w.level);
      // レベルの伸びと覚醒の上乗せを分けて書く（何が覚醒で変わったか分かるように）
      // レベルの伸びはレベルの式だけで出す（測り直した倍率の変化は別に書く）
      const lvPct = Math.round(((1 + 0.2 * (w.level - 1)) / (1 + 0.2 * (w.level - 2)) - 1) * 100);
      const scalePct = Math.round((w.ready.scale / oldScale - 1) * 100);
      const parts = [`レベル +${lvPct}%`, `覚醒 +${Math.round((AWAKEN_BONUS.damage - 1) * 100)}%`];
      if (Math.abs(scalePct) >= 2) parts.push(`動きの測り直し ${scalePct > 0 ? "+" : ""}${scalePct}%`);
      const changes = [
        `威力 ${before.damage.toFixed(1)}→${after.damage.toFixed(1)}（${parts.join("・")}）`,
        `間隔 ${before.cooldown.toFixed(2)}→${after.cooldown.toFixed(2)}秒`,
        w.spec.effect === oldEffect ? "効果：変化なし" : `効果：${w.spec.effect}`,
      ];
      const note =
        r.source === "fallback" ? `（${FALLBACK_LABEL[r.reason ?? "error"]}のため、動きはそのままで覚醒しました）`
        : r.source === "mock" ? "（モック：Claude 未接続のため動きはそのままです）"
        : undefined;
      return { name: w.spec.name, description: w.spec.description, changes, note };
    });
  }

  private async addGeneratedWeapon(result: GenerateResult): Promise<void> {
    const { spec } = result.weapon;
    console.log("[weapon]", result);

    // 同じ武器（同じキー）を既に持っていれば、その武器の強化にする
    const owned = this.weapons.find(
      (w) => w.spec.key === spec.key || normalizeForCache(w.spec.name) === normalizeForCache(spec.name),
    );
    if (owned) {
      await this.upgradeWeapon(owned);
      return;
    }
    const w = new Weapon(result.weapon);
    this.weapons.push(w);
    showWeaponToast(spec, w.rank, w.levelStats(1).damage, sourceLabel(result), (result.weapon.report?.pay ?? 0) > 0);
  }

  private finish(cleared: boolean): void {
    this.ended = true;
    const sec = Math.floor(this.elapsed);
    const cause = !cleared && this.lastHurtBy ? this.lastHurtBy : "";
    // ボスは名前ごとに：倒した✓、戦っている途中なら残りの割合、まだ出ていなければ —
    const alive = this.enemies.find((e) => e.boss && !e.dead);
    const bosses = BOSSES.map((b, i) => {
      if (this.killedBosses.includes(b.name)) return `${b.name}✓`;
      if (alive?.boss === b.name) return `${b.name}\u00a0残り${Math.ceil((alive.hp / alive.maxHp) * 100)}%`;
      return i < this.nextBoss ? b.name : `${b.name}\u00a0—`;
    }).join("　");
    const weaponStats = this.weapons.map((w) => ({
      name: `${w.awakened ? "★" : ""}${w.spec.name}`, rank: w.rank, level: w.level,
      damage: this.stats.get(w)?.damage ?? 0, kills: this.stats.get(w)?.kills ?? 0,
    }));
    const top = [...weaponStats].sort((a, b) => b.damage - a.damage)[0]?.name ?? "";
    const before = saveRecord({ sec, cleared, cause, best: top });
    const prev = before.last ? `前回 ${clock(before.last.sec)} → 今回 ${clock(sec)}${!before.best || sec > before.best.sec ? "（最高記録）" : `（最高 ${clock(before.best.sec)}）`}` : "";
    const lines = [
      cleared ? `生存 ${clock(sec)} / ${clock(RUN_SECONDS)}` : `${cause ? `${cause}に倒された` : "倒された"}（${clock(sec)}\u00a0/\u00a0${clock(RUN_SECONDS)}）`,
      `Lv ${this.level} ／ 撃破 ${this.kills}`,
      `ボス：${bosses}`,
      ...(prev ? [prev] : []),
    ];
    showResult(cleared, lines, weaponStats, () => this.scene.restart());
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

    // 草地で見えるよう、暗い縁取りを先に描く
    g.fillStyle(0x0b2233, 1);
    for (const gem of this.gems) {
      const half = (gem.value >= 10 ? 7 : gem.value >= 2 ? 4 : 3) + 1;
      g.fillRect(gem.x - half, gem.y - half, half * 2, half * 2);
    }
    g.fillStyle(0x44ddff, 1);
    for (const gem of this.gems) {
      // 経験値が多い宝石ほど大きく、ボスの宝石は金色
      const half = gem.value >= 10 ? 7 : gem.value >= 2 ? 4 : 3;
      if (gem.value >= 10) g.fillStyle(0xffd24a, 1);
      g.fillRect(gem.x - half, gem.y - half, half * 2, half * 2);
      if (gem.value >= 10) g.fillStyle(0x44ddff, 1);
    }

    this.chars.draw(this.elapsed, this.player, this.moving, this.facingLeft, this.enemies, this.hurtFlash > 0);

    // ボスが画面の外にいるときは、画面の端にボスの向きを示す矢印を出す
    const boss = this.enemies.find((e) => e.boss && !e.dead);
    const wg = this.warnG;
    wg.clear();
    if (boss && this.charge.state === "wind") {
      // 突進の向きと当たる帯を赤い帯で知らせる（だんだん濃く）。幅は実際に当たる幅（ボスと主人公の半径の和の2倍）
      const len = boss.speed * BOSS_CHARGE.speedMul * BOSS_CHARGE.dash + boss.radius;
      const k = Math.min(1, this.charge.t / BOSS_CHARGE.windup);
      const ex = boss.x + this.charge.dx * len;
      const ey = boss.y + this.charge.dy * len;
      wg.lineStyle(2 * (boss.radius + PLAYER.radius), 0xff3020, 0.3 + 0.25 * k);
      wg.lineBetween(boss.x, boss.y, ex, ey);
      wg.lineStyle(2 / cam.zoom, 0xffffff, 0.5 + 0.4 * k);
      wg.lineBetween(boss.x, boss.y, ex, ey);
    }
    if (boss) {
      const v = { x: this.player.x - vw / 2, y: this.player.y - vh / 2, right: this.player.x + vw / 2, bottom: this.player.y + vh / 2 };
      const pad = 28 / cam.zoom;
      const inside = boss.x > v.x && boss.x < v.right && boss.y > v.y && boss.y < v.bottom;
      if (!inside) {
        const ax = Math.min(v.right - pad, Math.max(v.x + pad, boss.x));
        const ay = Math.min(v.bottom - pad, Math.max(v.y + pad, boss.y));
        const a = Math.atan2(boss.y - this.player.y, boss.x - this.player.x);
        const s = 14 / cam.zoom;
        g.fillStyle(0xff5040, 0.9);
        g.fillTriangle(
          ax + Math.cos(a) * s, ay + Math.sin(a) * s,
          ax + Math.cos(a + 2.4) * s, ay + Math.sin(a + 2.4) * s,
          ax + Math.cos(a - 2.4) * s, ay + Math.sin(a - 2.4) * s,
        );
      }
    }

    this.glyphs.begin(this.player.x, this.player.y);
    this.circles.begin();
    for (const w of this.weapons) w.draw(g, this.glyphs, this.circles);
    this.circles.end();
    this.glyphs.end();

  }
}

// 動きを減らす設定の人には、画面の揺れと全画面の光を出さない
const REDUCED_MOTION = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// 最初の入力画面の説明。2回目からは前回の結果を添える（次に試すことを考えやすいように）
function firstLead(): string {
  const base = "敵の群れから5分生き延びよう。あなたの言葉が最初の武器になります（どんな言葉でも）";
  const { last } = loadRecords();
  if (!last) return base;
  const how = last.cleared ? "クリア" : `${last.cause ? `${last.cause}に倒された` : "倒された"}`;
  return `${base}\n前回：${clock(last.sec)} ${how}${last.best ? `／一番効いた武器：${last.best}` : ""}`;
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
    case "llm": return r.sharedKey ? "新しい武器（同じ意味の武器と同じ動き）" : r.retried ? "新しい武器（作り直し）" : "新しい武器";
    case "cache": return "新しい武器（キャッシュ）";
    case "mock": return "新しい武器（モック）";
    case "fallback": return `代わりの武器（${FALLBACK_LABEL[r.reason ?? "error"]}）`;
  }
}
