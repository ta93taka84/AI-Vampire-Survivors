// claude.ai の Artifact 上で使える機能（Claude 呼び出し・共有DB）への入口。
// Artifact 以外（ローカル・ファイル直開き）では window.claude が無く、すべて null になる。

export interface SampleOptions {
  signal?: AbortSignal;
  modelTier?: "quick" | "default" | "complex";
  cache?: boolean;
}
export interface SampleFn {
  json<T = unknown>(input: string, options?: SampleOptions): Promise<T>;
}

export interface DocSnapshot {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
export interface DocRef {
  get(): Promise<DocSnapshot>;
  set(data: Record<string, unknown>): Promise<void>;
}
export interface QuerySnapshot {
  docs: (DocSnapshot & { id: string })[];
}
export interface Query {
  orderBy(field: string, dir?: "asc" | "desc"): Query;
  limit(n: number): Query;
  get(): Promise<QuerySnapshot>;
}
export interface Db {
  doc(path: string): DocRef;
  collection(path: string): Query;
}

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

function use<T>(name: string): Promise<T | null> {
  // ?mock を付けると Artifact 上でも LLM を使わない
  if (new URLSearchParams(location.search).has("mock")) return Promise.resolve(null);
  if (!window.claude?.use) return Promise.resolve(null);
  // use がその場で例外を出す・Promise を返さないときも、ゲームは「無い」として起動する
  try {
    return Promise.resolve(window.claude.use(name)).then((x) => (x ?? null) as T | null, () => null);
  } catch {
    return Promise.resolve(null);
  }
}

// 起動時に一度だけ問い合わせる（解決まで数秒〜数十秒かかることがある）
export const samplePromise: Promise<SampleFn | null> = use<SampleFn>("sample");
export const dbPromise: Promise<Db | null> = use<Db>("db");

// 解決待ちが長いときは「無い」として扱う
export function within<T>(p: Promise<T | null>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}
