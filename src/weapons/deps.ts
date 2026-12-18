import { dbPromise, samplePromise, within } from "../llm/runtime";
import type { GeneratorDeps } from "./generator";
import { DbStore, MemoryStore } from "./store";

const memoryStore = new MemoryStore();
let dbStore: DbStore | null = null;

// 生成に使う Claude と保存先を返す。まだ接続できていなければモック・メモリで動く。
// waitMs: 準備を待つ長さ。開始直後（最初の武器）は準備が間に合わないことがあるので、呼ぶ側で長めにする
export async function getGeneratorDeps(waitMs = 3000): Promise<GeneratorDeps> {
  const [sample, db] = await Promise.all([within(samplePromise, waitMs), within(dbPromise, waitMs)]);
  if (db && !dbStore) dbStore = new DbStore(db);
  return { sample, store: db ? dbStore! : memoryStore };
}
