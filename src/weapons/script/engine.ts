// 武器スクリプトの命令を、ゲームの中の物（弾・場・線・爆発・演出）として動かす。
// Phaser には依存しない（強さを測る試しの戦闘でも同じ処理を使う）。
import { applyMark, markSnapshot } from "../../game/marks";
import type { Enemy, Vec } from "../../game/types";
import { LIMITS, parseCommands } from "./api";
import type { BurstCmd, Command, FieldCmd, FxCmd, LineCmd, MarkCmd, Motion, Shape, ShotCmd } from "./api";
import type { Hook, ScriptBox } from "./sandbox";

// 武器がゲームに触れるための窓口
export interface World {
  player: Vec & { hp: number; maxHp: number };
  moving: boolean;
  dirX: number;
  dirY: number;
  time: number;
  enemies: Enemy[];
  damage(e: Enemy, amount: number, flash: boolean, source: object): boolean; // 倒したら true
  heal(n: number): void;
  pay(n: number): void;
  objectCount(): number; // 全武器が出している物の数
}

// レベル・覚醒で変わる数値
export interface Params {
  cooldown: number;
  unit: number; // 基準ダメージ 1 の実数
  level: number;
  awakened: boolean;
  tame?: number; // 止める・遅くする・弱らせる印の時間と回復の倍率（0〜1、試しの戦闘で強すぎたときだけ 1 未満）
}

export interface Shot extends Vec {
  vx: number; vy: number; speed: number; motion: Motion; radius: number; life: number; age: number;
  pierceLeft: number; damage: number; shape: Shape; glyph: string; color?: string; rehit: number;
  orbitR: number; spin: number; turn: number; angle: number; ox: number; oy: number;
  target: Enemy | null; mark?: MarkCmd; burst?: ShotCmd["burst"]; returning: boolean;
  hitAt: Map<Enemy, number>;
}
export interface Field extends Vec { follow: boolean; radius: number; life: number; age: number; damage: number; tick: number; color?: string; mark?: MarkCmd }
export interface LineFx { x1: number; y1: number; x2: number; y2: number; width: number; life: number; color?: string }
export interface BurstFx extends Vec { radius: number; life: number; color?: string }
export interface Fx extends FxCmd { age: number }

const FIELD_TICK = 0.25;
const LINE_SHOW = 0.3; // 見た目だけ。短いと線の武器が画面に映らない
const BURST_SHOW = 0.3;
const PERSISTENT = new Set<Motion>(["orbit", "still"]); // 寿命まで残り、同じ敵に間を空けて何度も当たる

const d2 = (a: Vec, b: Vec) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export class ScriptCore {
  shots: Shot[] = [];
  fields: Field[] = [];
  lines: LineFx[] = [];
  bursts: BurstFx[] = [];
  fx: Fx[] = [];
  errors = 0; // スクリプトの実行エラーの数（試しの戦闘で見る）
  lastError = "";
  private fireTimer = 0;
  private tickTimer = 0;
  private hits: Record<string, unknown>[] = [];
  private kills: Record<string, unknown>[] = [];
  private hurt = 0;
  private hitsThisSec = 0;
  private fxThisSec = 0;
  private paidThisSec = 0;
  private secTimer = 0;
  private clock = 0;
  private byId = new Map<number, Enemy>();

  constructor(readonly box: ScriptBox, private owner: object, private rng: () => number = Math.random) {}

  get objectCount(): number {
    return this.shots.length + this.fields.length;
  }
  get broken(): string | null {
    return this.box.broken;
  }

  onHurt(amount: number): void {
    this.hurt += amount;
  }

  update(dt: number, w: World, p: Params): void {
    this.clock += dt;
    this.secTimer += dt;
    if (this.secTimer >= 1) {
      this.secTimer -= 1;
      this.hitsThisSec = this.fxThisSec = this.paidThisSec = 0;
    }
    this.byId.clear();
    for (const e of w.enemies) if (!e.dead) this.byId.set(e.id, e);

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = p.cooldown;
      this.call("fire", {}, w, p);
    }
    this.tickTimer -= dt;
    if (this.tickTimer <= 0) {
      this.tickTimer = 1 / LIMITS.tickHz;
      this.call("tick", {}, w, p);
      // 受けたダメージは tick と同じ間隔でまとめて知らせる（接触中は毎フレーム減るため）
      if (this.hurt > 0) {
        this.call("hurt", { amount: Math.round(this.hurt * 10) / 10 }, w, p);
        this.hurt = 0;
      }
    }

    this.stepShots(dt, w, p);
    this.stepFields(dt, w, p);
    for (const l of this.lines) l.life -= dt;
    this.lines = this.lines.filter((l) => l.life > 0);
    for (const b of this.bursts) b.life -= dt;
    this.bursts = this.bursts.filter((b) => b.life > 0);
    for (const f of this.fx) f.age += dt;
    this.fx = this.fx.filter((f) => f.age < f.life);

    if (this.hits.length) {
      const events = this.hits;
      this.hits = [];
      this.call("hit", { events }, w, p);
    }
    if (this.kills.length) {
      const events = this.kills;
      this.kills = [];
      this.call("kill", { events }, w, p);
    }
  }

  private call(hook: Hook, extra: Record<string, unknown>, w: World, p: Params): void {
    if (!this.box.hooks.has(hook)) return;
    const pl = w.player;
    const state = {
      cap: LIMITS.commandsPerCall,
      player: { x: r1(pl.x), y: r1(pl.y), hp: r1(pl.hp), maxHp: pl.maxHp, moving: w.moving, dirX: r2(w.dirX), dirY: r2(w.dirY) },
      time: r2(w.time), level: p.level, cooldown: r2(p.cooldown), awakened: p.awakened, mine: this.objectCount,
      enemies: nearest(pl, w.enemies, LIMITS.enemiesVisible).map((e) => snap(e, pl)),
      ...extra,
    };
    const r = this.box.call(hook, state, this.clock * 1000); // 時間の予算はゲーム内の1秒ごと（試しの戦闘の早回しでも同じ基準）
    if (!r.ok) {
      this.errors += 1;
      this.lastError = r.error;
      return;
    }
    for (const c of parseCommands(r.commands, LIMITS.commandsPerCall)) this.apply(c, w, p);
  }

  private room(w: World): boolean {
    return this.objectCount < LIMITS.objectsPerWeapon && w.objectCount() < LIMITS.objectsTotal;
  }

  private apply(c: Command, w: World, p: Params): void {
    switch (c.t) {
      case "shot": if (this.room(w)) this.addShot(c.c, w); break;
      case "field": if (this.room(w)) this.addField(c.c, w); break;
      case "line": this.addLine(c.c, w, p); break;
      case "burst": this.doBurst(c.c, w, p); break;
      case "mark": {
        const e = this.byId.get(c.id);
        if (e) applyMark(e, c.c, p.unit, this.owner, w.player, p.tame);
        break;
      }
      case "heal": w.heal(c.n * (p.tame ?? 1)); break;
      case "pay": {
        const n = Math.min(c.n, LIMITS.payPerSec - this.paidThisSec);
        if (n > 0) {
          this.paidThisSec += n;
          w.pay(n);
        }
        break;
      }
      case "fx":
        if (this.fxThisSec < LIMITS.fxPerSec) {
          this.fxThisSec += 1;
          this.fx.push({ ...c.c, age: 0 });
        }
        break;
    }
  }

  private aim(from: Vec, angle: number | undefined, toward: number | undefined, w: World): { a: number; target: Enemy | null } {
    const t = toward !== undefined ? this.byId.get(toward) ?? null : null;
    if (t) return { a: Math.atan2(t.y - from.y, t.x - from.x), target: t };
    if (angle !== undefined) return { a: angle, target: null };
    const n = nearest(from, w.enemies, 1)[0] ?? null;
    if (n) return { a: Math.atan2(n.y - from.y, n.x - from.x), target: n };
    return { a: this.rng() * Math.PI * 2, target: null };
  }

  private addShot(c: ShotCmd, w: World): void {
    const pl = w.player;
    let x = c.x ?? pl.x;
    let y = c.y ?? pl.y;
    const { a, target } = this.aim({ x, y }, c.angle, c.toward, w);
    if (c.motion === "fall" && (c.x === undefined || c.y === undefined) && target) {
      x = target.x; // 落ちてくる物は、場所の指定がなければ狙った敵の足元に落ちる
      y = target.y;
    }
    const s: Shot = {
      x, y, vx: Math.cos(a) * c.speed, vy: Math.sin(a) * c.speed, speed: c.speed, motion: c.motion,
      radius: c.radius, life: c.life, age: 0, pierceLeft: c.pierce, damage: c.damage, shape: c.shape,
      glyph: c.glyph, color: c.color, rehit: c.rehit, orbitR: c.orbitRadius, spin: c.spin, turn: c.turn,
      angle: a, ox: x, oy: y, target, mark: c.mark, burst: c.burst, returning: false, hitAt: new Map(),
    };
    if (c.motion === "orbit") {
      s.x = pl.x + Math.cos(a) * s.orbitR;
      s.y = pl.y + Math.sin(a) * s.orbitR;
    }
    this.shots.push(s);
  }

  private stepShots(dt: number, w: World, p: Params): void {
    const pl = w.player;
    const keep: Shot[] = [];
    for (const s of this.shots) {
      s.age += dt;
      switch (s.motion) {
        case "straight": s.x += s.vx * dt; s.y += s.vy * dt; break;
        case "homing": {
          if (!s.target || s.target.dead) s.target = nearest(s, w.enemies, 1)[0] ?? null;
          if (s.target) {
            const want = Math.atan2(s.target.y - s.y, s.target.x - s.x);
            const cur = Math.atan2(s.vy, s.vx);
            let diff = want - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const na = cur + Math.max(-s.turn * dt, Math.min(s.turn * dt, diff));
            s.vx = Math.cos(na) * s.speed;
            s.vy = Math.sin(na) * s.speed;
          }
          s.x += s.vx * dt; s.y += s.vy * dt;
          break;
        }
        case "orbit":
          s.angle += s.spin * dt;
          s.x = pl.x + Math.cos(s.angle) * s.orbitR;
          s.y = pl.y + Math.sin(s.angle) * s.orbitR;
          break;
        case "boomerang": {
          if (!s.returning && s.age >= s.life / 2) s.returning = true;
          if (s.returning) {
            const dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy) || 1;
            s.vx = (dx / d) * s.speed; s.vy = (dy / d) * s.speed;
            if (d < 16) s.age = s.life;
            s.hitAt.clear(); // 戻りでも同じ敵に当たる
          }
          s.x += s.vx * dt; s.y += s.vy * dt;
          break;
        }
        case "spiral": {
          s.angle += s.spin * dt;
          const r = s.speed * s.age;
          s.x = s.ox + Math.cos(s.angle) * r;
          s.y = s.oy + Math.sin(s.angle) * r;
          break;
        }
        case "fall":
        case "still":
          break;
      }
      let alive = s.age < s.life;
      if (s.motion === "fall") {
        if (!alive) this.doBurst({ x: s.x, y: s.y, radius: s.burst?.radius ?? Math.max(30, s.radius * 3), damage: s.burst?.damage ?? s.damage, color: s.color, mark: s.burst?.mark ?? s.mark }, w, p);
        if (alive) keep.push(s);
        continue;
      }
      for (const e of w.enemies) {
        if (!alive) break;
        if (e.dead || d2(e, s) > (e.radius + s.radius) ** 2) continue;
        const last = s.hitAt.get(e);
        if (PERSISTENT.has(s.motion)) {
          if (last !== undefined && this.clock - last < s.rehit) continue;
        } else if (last !== undefined) continue;
        s.hitAt.set(e, this.clock);
        this.strike(e, s.damage, s.mark, w, p);
        if (!PERSISTENT.has(s.motion)) {
          s.pierceLeft -= 1;
          if (s.pierceLeft < 0) alive = false;
        }
      }
      if (alive) keep.push(s);
      else if (s.burst) this.doBurst({ x: s.x, y: s.y, radius: s.burst.radius, damage: s.burst.damage, color: s.color, mark: s.burst.mark }, w, p);
    }
    this.shots = keep;
  }

  private addField(c: FieldCmd, w: World): void {
    const pl = w.player;
    this.fields.push({
      x: c.x ?? pl.x, y: c.y ?? pl.y, follow: c.follow, radius: c.radius, life: c.life, age: 0,
      damage: c.damage, tick: 0, color: c.color, mark: c.mark,
    });
  }

  private stepFields(dt: number, w: World, p: Params): void {
    for (const f of this.fields) {
      f.age += dt;
      if (f.follow) {
        f.x = w.player.x;
        f.y = w.player.y;
      }
      f.tick -= dt;
      if (f.tick > 0) continue;
      f.tick = FIELD_TICK;
      for (const e of w.enemies) {
        if (!e.dead && d2(e, f) < (f.radius + e.radius) ** 2) this.strike(e, f.damage * FIELD_TICK, f.mark, w, p, f.damage > 0);
      }
    }
    this.fields = this.fields.filter((f) => f.age < f.life);
  }

  private addLine(c: LineCmd, w: World, p: Params): void {
    const pl = w.player;
    const x1 = c.x1 ?? pl.x, y1 = c.y1 ?? pl.y;
    let x2 = c.x2, y2 = c.y2;
    if (x2 === undefined || y2 === undefined) {
      const { a } = this.aim({ x: x1, y: y1 }, c.angle, c.toward, w);
      x2 = x1 + Math.cos(a) * c.length;
      y2 = y1 + Math.sin(a) * c.length;
    } else {
      // 終点の指定でも長さの上限は守る
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len > 600) {
        x2 = x1 + ((x2 - x1) / len) * 600;
        y2 = y1 + ((y2 - y1) / len) * 600;
      }
    }
    const seg = { x1, y1, x2, y2 };
    for (const e of w.enemies) if (!e.dead && segD2(e, seg) < (c.width / 2 + e.radius) ** 2) this.strike(e, c.damage, c.mark, w, p);
    if (this.lines.length < LIMITS.linesPerWeapon) this.lines.push({ ...seg, width: c.width, life: LINE_SHOW, color: c.color });
  }

  private doBurst(c: BurstCmd, w: World, p: Params): void {
    for (const e of w.enemies) if (!e.dead && d2(e, c) < (c.radius + e.radius) ** 2) this.strike(e, c.damage, c.mark, w, p);
    if (this.bursts.length < LIMITS.linesPerWeapon) this.bursts.push({ x: c.x, y: c.y, radius: c.radius, life: BURST_SHOW, color: c.color });
  }

  // 1回の命中：ダメージ、状態、hit・kill の知らせ
  private strike(e: Enemy, k: number, mark: MarkCmd | undefined, w: World, p: Params, flash = true): void {
    if (e.dead) return;
    if (mark) applyMark(e, mark, p.unit, this.owner, w.player, p.tame);
    const killed = k > 0 ? w.damage(e, k * p.unit, flash, this.owner) : false;
    if (this.box.hooks.has("hit") && this.hitsThisSec < LIMITS.hitsPerSec && this.hits.length < LIMITS.eventsPerCall) {
      this.hitsThisSec += 1;
      this.hits.push(snap(e, w.player));
    }
    if (killed) this.notifyKill(e, w.player);
  }

  // 倒れた敵を kill で知らせる。自分で倒したときのほか、自分の印が付いた敵を別の武器や継続ダメージが倒したときも呼ばれる
  notifyKill(e: Enemy, player: Vec): void {
    if (!this.box.hooks.has("kill") || this.kills.length >= LIMITS.eventsPerCall) return;
    if (this.kills.some((k) => k.id === e.id)) return;
    this.kills.push(snap(e, player));
  }

  dispose(): void {
    this.box.dispose();
  }
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function snap(e: Enemy, p: Vec): Record<string, unknown> {
  return {
    id: e.id, x: r1(e.x), y: r1(e.y), hp: r1(Math.max(0, e.hp)), maxHp: r1(e.maxHp),
    dist: r1(Math.sqrt(d2(e, p))), boss: !!e.boss, marks: markSnapshot(e),
  };
}

// 近い順に n 体（全体を並べ替えずに上位だけ取る）
export function nearest(p: Vec, enemies: Enemy[], n: number): Enemy[] {
  const best: { e: Enemy; d: number }[] = [];
  for (const e of enemies) {
    if (e.dead) continue;
    // 中心ではなく体の縁までの距離で比べる（大きいボスが、近くの雑魚の陰で狙われなくなるのを防ぐ）
    const d = Math.max(0, Math.sqrt(d2(e, p)) - e.radius);
    if (best.length < n) {
      best.push({ e, d });
      best.sort((a, b) => a.d - b.d);
    } else if (d < best[n - 1].d) {
      best[n - 1] = { e, d };
      best.sort((a, b) => a.d - b.d);
    }
  }
  return best.map((b) => b.e);
}

function segD2(p: Vec, s: { x1: number; y1: number; x2: number; y2: number }): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / L));
  return (p.x - (s.x1 + t * dx)) ** 2 + (p.y - (s.y1 + t * dy)) ** 2;
}
