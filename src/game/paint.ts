// 重厚なファンタジー調でキャラを描く道具。キャンバスに図形を描き、
// 光は左上から：明るい面から暗い面へのグラデーション、右下の影、左上の縁の光（リムライト）、細い暗い縁取り。
// 最後に細かな粒（筆のムラのような質感）を乗せる。

export type Ctx = CanvasRenderingContext2D;
export type PathFn = (c: Ctx, dx: number, dy: number) => void;

export interface Material {
  light: string; // 光の当たる面
  mid: string;
  dark: string; // 影の面
  rim?: string; // 縁の光（省略時は light）
}

export const pathEllipse = (x: number, y: number, rx: number, ry: number, rot = 0): PathFn => (c, dx, dy) => {
  c.moveTo(x + dx + rx * Math.cos(rot), y + dy + rx * Math.sin(rot));
  c.ellipse(x + dx, y + dy, rx, ry, rot, 0, Math.PI * 2);
};

// 点の列を通るなめらかな閉じた形（各辺の中点を結ぶ2次曲線）
export const pathSmooth = (pts: readonly (readonly [number, number])[]): PathFn => (c, dx, dy) => {
  const n = pts.length;
  const mid = (i: number) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2 + dx, (pts[i][1] + pts[(i + 1) % n][1]) / 2 + dy];
  const [sx, sy] = mid(n - 1);
  c.moveTo(sx, sy);
  for (let i = 0; i < n; i++) {
    const [mx, my] = mid(i);
    c.quadraticCurveTo(pts[i][0] + dx, pts[i][1] + dy, mx, my);
  }
  c.closePath();
};

export const pathPoly = (pts: readonly (readonly [number, number])[]): PathFn => (c, dx, dy) => {
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x + dx, y + dy) : c.lineTo(x + dx, y + dy)));
  c.closePath();
};

function bounds(path: PathFn): { x: number; y: number; w: number; h: number } {
  // 形のおおよその範囲（グラデーションの向きを決めるため）。描かずに範囲だけ測る
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.beginPath();
  path(probe, 0, 0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let y = 0; y <= 128; y += 3) {
    for (let x = 0; x <= 128; x += 3) {
      if (!probe.isPointInPath(x, y)) continue;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

// 立体として塗る
export function volume(c: Ctx, path: PathFn, m: Material, opts: { shade?: number; rim?: number; outline?: boolean } = {}): void {
  const { shade = 4, rim = 1.6, outline = true } = opts;
  const b = bounds(path);
  c.save();
  c.beginPath();
  path(c, 0, 0);
  // 左上が明るく右下が暗いグラデーション
  const g = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  g.addColorStop(0, m.light);
  g.addColorStop(0.5, m.mid);
  g.addColorStop(1, m.dark);
  c.fillStyle = g;
  c.fill();
  c.clip();
  // 右下の影：右下へずらした形の外側
  c.beginPath();
  c.rect(-50, -50, 300, 300);
  path(c, -shade, -shade);
  c.fillStyle = withAlpha(m.dark, 0.55);
  c.fill("evenodd");
  // 左上の縁の光：右下へずらした形の外側（細い帯）
  c.beginPath();
  c.rect(-50, -50, 300, 300);
  path(c, rim, rim);
  c.fillStyle = withAlpha(m.rim ?? m.light, 0.75);
  c.fill("evenodd");
  c.restore();
  if (outline) {
    c.save();
    c.beginPath();
    path(c, 0, 0);
    c.strokeStyle = "rgba(8,6,12,0.85)";
    c.lineWidth = 1.6;
    c.lineJoin = "round";
    c.stroke();
    c.restore();
  }
}

// 単色で塗る（細部）
export function flat(c: Ctx, path: PathFn, color: string): void {
  c.beginPath();
  path(c, 0, 0);
  c.fillStyle = color;
  c.fill();
}

export function stroke(c: Ctx, pts: readonly (readonly [number, number])[], width: number, color: string, cap: CanvasLineCap = "round"): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = cap;
  c.lineJoin = "round";
  c.stroke();
}

// 光る点（魔法・目など）。周りにやわらかい光のにじみ
export function glow(c: Ctx, x: number, y: number, r: number, color: string, core = "#ffffff"): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, core);
  g.addColorStop(0.25, color);
  g.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// 筆のムラのような細かな粒。塗られた部分だけ明るさを少し揺らす
export function grain(c: Ctx, seed: number, amount = 10): void {
  const { width, height } = c.canvas;
  const img = c.getImageData(0, 0, width, height);
  let s = seed >>> 0 || 1;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    if (img.data[i + 3] === 0) continue;
    const d = ((s >>> 16) / 65536 - 0.5) * amount;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + d));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + d));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + d));
  }
  c.putImageData(img, 0, 0);
}
