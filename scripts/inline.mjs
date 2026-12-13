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

// claude.ai の Artifact 用。公開時に doctype/html/head/body が自動で付くため、中身だけを書き出す。
const head = html.match(/<head>([\s\S]*)<\/head>/)[1]
  .replace(/<meta charset[^>]*>\s*/i, "")
  .replace(/<meta name="viewport"[^>]*>\s*/i, "")
  .replace(/<title>[\s\S]*?<\/title>/, `<title>言葉の武器サバイバー</title>
    <meta name="claude:search" content="言葉を入力すると Claude がその場で武器に変えるヴァンパイアサバイバー風のブラウザゲームのテスト版。WASD で移動し、攻撃は自動。レベルアップのたびに言葉で新しい武器を作り、5分間生き残る。暗い画面に円で描いた敵と色付きの武器エフェクト。">`);
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
const artifact = `${head.trim()}\n<style>:root{color-scheme:dark}</style>\n${body.trim()}\n`;
writeFileSync(`${dir}/artifact.html`, artifact);
console.log(`${dir}/artifact.html (${(artifact.length / 1024).toFixed(0)} KB)`);
