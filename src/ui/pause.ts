// ゲーム外の画面（テスト画面など）を開いている間、ゲームを止める
let openCount = 0;
export const uiPause = {
  push() { openCount += 1; },
  pop() { openCount = Math.max(0, openCount - 1); },
  get active() { return openCount > 0; },
};
