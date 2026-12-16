#!/usr/bin/env python3
# Stop フック：今回の返答（最後のユーザーの発言より後のアシスタントの文章）に英語の段落があれば止めて、日本語で書き直させる。
import json
import re
import sys

JA = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]")
LATIN = re.compile(r"[A-Za-z]")


def strip_code(t: str) -> str:
    t = re.sub(r"```.*?```", " ", t, flags=re.S)  # コードブロック
    t = re.sub(r"`[^`\n]*`", " ", t)  # インラインのコード
    t = re.sub(r"https?://\S+", " ", t)  # URL
    t = re.sub(r"\S+\.(ts|js|mjs|json|md|html|py|png|css)\b", " ", t)  # ファイル名
    return t


def english_lines(text: str) -> list[str]:
    bad = []
    for line in strip_code(text).splitlines():
        latin = len(LATIN.findall(line))
        ja = len(JA.findall(line))
        # 英字が多く、日本語がほとんどない行（技術用語が混ざった日本語の行は通す）
        if latin >= 25 and ja < latin * 0.1:
            bad.append(line.strip()[:80])
    return bad


def main() -> None:
    data = json.load(sys.stdin)
    if data.get("stop_hook_active"):
        return  # 書き直しの後は止めない（止め続けるのを防ぐ）
    path = data.get("transcript_path")
    if not path:
        return
    entries = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                entries.append(json.loads(line))
            except json.JSONDecodeError:
                pass
    # 最後のユーザーの発言（ツールの結果ではないもの）の位置
    start = 0
    for i, e in enumerate(entries):
        if e.get("type") != "user":
            continue
        c = e.get("message", {}).get("content")
        if isinstance(c, str) or (isinstance(c, list) and any(b.get("type") == "text" for b in c if isinstance(b, dict))):
            start = i
    bad = []
    for e in entries[start + 1:]:
        if e.get("type") != "assistant":
            continue
        for b in e.get("message", {}).get("content") or []:
            if isinstance(b, dict) and b.get("type") == "text":
                bad += english_lines(b.get("text", ""))
    if bad:
        print(json.dumps({
            "decision": "block",
            "reason": "英語の文章がありました。ユーザーへの文章（途中経過・確認・報告を含む）はすべて日本語で書く決まりです。"
                      "英語だった部分を日本語で書き直して、もう一度返答してください。該当: " + " / ".join(bad[:3]),
        }, ensure_ascii=False))


if __name__ == "__main__":
    main()
