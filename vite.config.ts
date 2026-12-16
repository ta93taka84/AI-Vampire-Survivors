import { defineConfig } from "vite";

// 1ファイルにまとめて配る（scripts/inline.mjs）ため、後から読み込む部分（QuickJS の WebAssembly）も本体に入れる
export default defineConfig({
  build: {
    rollupOptions: { output: { inlineDynamicImports: true } },
    chunkSizeWarningLimit: 4000,
  },
});
