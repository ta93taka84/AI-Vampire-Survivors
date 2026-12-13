import { dbPromise, samplePromise, within } from "../llm/runtime";
import type { GeneratorDeps } from "./generator";
import { DbStore, MemoryStore } from "./store";

const memoryStore = new MemoryStore();
let dbStore: DbStore | null = null;

// 生成に使う Claude と保存先を返す。まだ接続できていなければモック・メモリで動く。
export async function getGeneratorDeps(): Promise<GeneratorDeps> {
  const [sample, db] = await Promise.all([within(samplePromise, 3000), within(dbPromise, 3000)]);
  if (db && !dbStore) dbStore = new DbStore(db);
  return { sample, store: db ? dbStore! : memoryStore };
}
