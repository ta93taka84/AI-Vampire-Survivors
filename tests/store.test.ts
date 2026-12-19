import { describe, expect, it } from "vitest";
import { DbStore, READ } from "../src/weapons/store";
import type { Db } from "../src/llm/runtime";

// 応答しない共有DB（get が終わらない）
const hangingDb = (): Db & { reads: number } => {
  const db = {
    reads: 0,
    doc: () => ({ get: () => { db.reads++; return new Promise<never>(() => {}); }, set: async () => {} }),
    collection: () => { throw new Error("unused"); },
  };
  return db as unknown as Db & { reads: number };
};

describe("共有DBの読み込み", () => {
  it("時間切れが続いたら、しばらく読まずにすぐ返す（生成の待ちが毎回延びない）", async () => {
    const saved = { ...READ };
    Object.assign(READ, { timeoutMs: 30, slowTimeoutMs: 10, pauseAfter: 2, pauseMs: 60000 });
    try {
      const db = hangingDb();
      let t = 0;
      const store = new DbStore(db, () => t);
      const t0 = performance.now();
      expect(await store.getKey("a")).toBeNull(); // 30ms 待って時間切れ
      expect(await store.getKey("b")).toBeNull(); // 次は 10ms で時間切れ → しばらく読まない
      const t1 = performance.now();
      expect(await store.getKey("c")).toBeNull(); // 読まずにすぐ返る
      expect(performance.now() - t1).toBeLessThan(5);
      expect(t1 - t0).toBeLessThan(200);
      expect(db.reads).toBe(2);
      t = 61000; // 1分たてばまた読む
      await store.getKey("d");
      expect(db.reads).toBe(3);
    } finally {
      Object.assign(READ, saved);
    }
  });
});
