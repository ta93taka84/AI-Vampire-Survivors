import type { Db } from "../llm/runtime";
import { fnv1a } from "./mock";
import { validateSpec } from "./schema";
import type { WeaponSpec } from "./schema";

// 武器のキャッシュ。
// - 入力キャッシュ: 正規化した入力 → 武器（同じ言葉は同じ結果）
// - キーキャッシュ: 正規化キー → 武器のコードと強さ（「炎の鞭」と「fire whip」が同じ武器になる）
// 第2版（武器ごとのコード）。保存先に 2 を付け、旧版の武器は読まない（消さずに残す）
export interface WeaponStore {
  getInput(norm: string): Promise<WeaponSpec | null>;
  setInput(norm: string, spec: WeaponSpec): Promise<void>;
  getKey(key: string): Promise<WeaponSpec | null>;
  setKey(key: string, spec: WeaponSpec, meta: Record<string, unknown>): Promise<void>;
  // 覚醒結果（未検証の生データを返す。検証は awaken.ts で行う）
  getAwaken(id: string): Promise<unknown>;
  setAwaken(id: string, data: Record<string, unknown>): Promise<void>;
}

export class MemoryStore implements WeaponStore {
  private inputs = new Map<string, WeaponSpec>();
  private keys = new Map<string, WeaponSpec>();
  async getInput(norm: string) { return this.inputs.get(norm) ?? null; }
  async setInput(norm: string, spec: WeaponSpec) { this.inputs.set(norm, spec); }
  async getKey(key: string) { return this.keys.get(key) ?? null; }
  async setKey(key: string, spec: WeaponSpec) { this.keys.set(key, spec); }
  private awakens = new Map<string, Record<string, unknown>>();
  async getAwaken(id: string) { return this.awakens.get(id) ?? null; }
  async setAwaken(id: string, data: Record<string, unknown>) { this.awakens.set(id, data); }
}

// 読み込みの待ち。時間切れになったら次からは短く待ち、続けて時間切れなら少しの間は読まない（生成の待ちが毎回数秒ずつ延びないように）
export const READ = { timeoutMs: 3000, slowTimeoutMs: 800, pauseAfter: 2, pauseMs: 60000 };

// Artifact の共有DBに保存する（全プレイヤー共通）。読めないときはメモリだけで動く。
// DB の中身は他の人も書けるため、読んだら必ず検証し直す（呼び出し側で forge も通す）。
export class DbStore implements WeaponStore {
  private mem = new MemoryStore();
  private timeouts = 0; // 続けて時間切れになった回数
  private pausedUntil = 0;
  constructor(private db: Db, private now: () => number = Date.now) {}

  private async readRaw(path: string): Promise<Record<string, unknown> | null> {
    if (this.now() < this.pausedUntil) return null;
    const wait = this.timeouts > 0 ? READ.slowTimeoutMs : READ.timeoutMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const snap = await Promise.race([
        this.db.doc(path).get(),
        new Promise<"timeout">((r) => { timer = setTimeout(() => r("timeout"), wait); }),
      ]);
      if (snap === "timeout") {
        this.timeouts += 1;
        if (this.timeouts >= READ.pauseAfter) {
          this.pausedUntil = this.now() + READ.pauseMs;
          this.timeouts = 0;
        }
        return null;
      }
      this.timeouts = 0;
      return snap && snap.exists ? snap.data() ?? null : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async read(path: string): Promise<WeaponSpec | null> {
    return validateSpec((await this.readRaw(path))?.spec);
  }

  private write(path: string, data: Record<string, unknown>): void {
    // 書き込み失敗（閲覧のみの権限など）はゲームを止めない。その場で例外が出る場合も拾う
    try {
      this.db.doc(path).set(data).catch(() => {});
    } catch {
      // 何もしない
    }
  }

  async getInput(norm: string) {
    return (await this.mem.getInput(norm)) ?? this.read(`inputs2/i${fnv1a(norm).toString(16)}`);
  }
  async setInput(norm: string, spec: WeaponSpec) {
    await this.mem.setInput(norm, spec);
    this.write(`inputs2/i${fnv1a(norm).toString(16)}`, { input: norm, spec: { ...spec } });
  }
  async getKey(key: string) {
    return (await this.mem.getKey(key)) ?? this.read(`weapons2/${key}`);
  }
  async setKey(key: string, spec: WeaponSpec, meta: Record<string, unknown>) {
    await this.mem.setKey(key, spec);
    this.write(`weapons2/${key}`, { spec: { ...spec }, ...meta });
  }

  async getAwaken(id: string) {
    return (await this.mem.getAwaken(id)) ?? this.readRaw(`awakened2/${id}`);
  }
  async setAwaken(id: string, data: Record<string, unknown>) {
    await this.mem.setAwaken(id, data);
    this.write(`awakened2/${id}`, data);
  }
}
