// dist/index.html の JS と CSS を埋め込み、1ファイルで遊べる dist/play.html を作る
import { readFileSync, writeFileSync } from "node:fs";

const dir = "dist";
let html = readFileSync(`${dir}/index.html`, "utf8");

html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_, src) => {
  const js = readFileSync(dir + src, "utf8").replace(/<\/script/gi, "<\\/script");
  return `<script type="module">${js}</script>`;
});
html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_, href) => {
  return `<style>${readFileSync(dir + href, "utf8")}</style>`;
});

if (/src="\/assets|href="\/assets/.test(html)) throw new Error("埋め込めていないファイルがあります");
writeFileSync(`${dir}/play.html`, html);
console.log(`${dir}/play.html (${(html.length / 1024).toFixed(0)} KB)`);
