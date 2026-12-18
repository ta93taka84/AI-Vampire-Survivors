// 前回と最高の成績（この端末だけ）。保存できない環境でも、同じタブの中では覚えておく
export interface RunRecord {
  sec: number;
  cleared: boolean;
  cause: string; // 倒した相手（クリアなら ""）
  best: string; // 一番与ダメージの多かった武器
}

const KEY = "word-survivors:records";
let memory: { last: RunRecord | null; best: RunRecord | null } = { last: null, best: null };

export function loadRecords(): { last: RunRecord | null; best: RunRecord | null } {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as typeof memory;
      if (v && typeof v === "object") memory = { last: v.last ?? null, best: v.best ?? null };
    }
  } catch {
    // 読めなければ同じタブの中の記録だけを使う
  }
  return memory;
}

// 今回を保存し、保存前の記録（前回・最高）を返す
export function saveRecord(r: RunRecord): { last: RunRecord | null; best: RunRecord | null } {
  const before = loadRecords();
  const best = !before.best || r.sec > before.best.sec ? r : before.best;
  memory = { last: r, best };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // 保存できない環境（プライベートウィンドウなど）でも遊べる
  }
  return before;
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
