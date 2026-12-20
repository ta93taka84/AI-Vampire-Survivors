import { dbPromise, samplePromise, within } from "../llm/runtime";
import type { GeneratorDeps } from "./generator";
import type { WeaponSpec } from "./schema";
import { DbStore, MemoryStore } from "./store";
import type { WeaponStore } from "./store";

// 保存先。共有DBの準備を待たずに使い始め、準備ができたら共有DBに切り替える。
// 準備前の書き込みは覚えておき、切り替えたときに共有DBへ書く（最初の武器も共有される）。
// 以前は Claude と共有DBの両方の準備を待っていたため、DB の準備が遅いと最初の武器が数秒余計に待った
class LateStore implements WeaponStore {
  private mem = new MemoryStore();
  private db: DbStore | null = null;
  private queued: ((s: DbStore) => void)[] = [];

  attach(db: DbStore): void {
    if (this.db) return;
    this.db = db;
    for (const f of this.queued.splice(0)) f(db);
  }

  private write(f: (s: WeaponStore) => Promise<void>): Promise<void> {
    if (this.db) return f(this.db);
    this.queued.push((s) => void f(s));
    return f(this.mem);
  }

  async getInput(norm: string) { return (await this.mem.getInput(norm)) ?? (this.db ? this.db.getInput(norm) : null); }
  setInput(norm: string, spec: WeaponSpec) { return this.write((s) => s.setInput(norm, spec)); }
  async getKey(key: string) { return (await this.mem.getKey(key)) ?? (this.db ? this.db.getKey(key) : null); }
  setKey(key: string, spec: WeaponSpec, meta: Record<string, unknown>) { return this.write((s) => s.setKey(key, spec, meta)); }
  async getAwaken(id: string) { return (await this.mem.getAwaken(id)) ?? (this.db ? this.db.getAwaken(id) : null); }
  setAwaken(id: string, data: Record<string, unknown>) { return this.write((s) => s.setAwaken(id, data)); }
  setFail(data: Record<string, unknown>) { return this.write((s) => s.setFail?.(data) ?? Promise.resolve()); }
}

const store = new LateStore();
void dbPromise.then((db) => { if (db) store.attach(new DbStore(db)); });

// 生成に使う Claude と保存先を返す。Claude がまだ準備できていなければモックで動く。
// waitMs: Claude の準備を待つ長さ。開始直後（最初の武器）は準備が間に合わないことがあるので、呼ぶ側で長めにする
export async function getGeneratorDeps(waitMs = 3000): Promise<GeneratorDeps> {
  const sample = await within(samplePromise, waitMs);
  return { sample, store };
}
