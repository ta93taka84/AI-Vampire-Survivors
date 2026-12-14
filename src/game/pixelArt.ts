// ドット絵を作るための道具。部品を図形で小さなキャンバスに描き、
// 最後に「色を決めた色数に寄せる」「外側に暗い同系色の輪郭を付ける」ことでドット絵にする。
// 陰影は1素材につき 暗・中・明・ハイライト の4段階（光は左上から）。

export type Ramp = readonly [string, string, string, string]; // 暗, 中, 明, ハイライト
export type Ctx = CanvasRenderingContext2D;
type PathFn = (c: Ctx, dx: number, dy: number) => void;

// 描いている間に使った色を集める（最後に色を寄せる先になる）
let used = new Set<string>();

export function beginPaint(): void {
  used = new Set();
}

export function usedColors(): string[] {
  return [...used];
}

function use(color: string): string {
  used.add(color);
  return color;
}

// 部品を4段階の陰影で塗る。右下に影、左上に明るい帯、その一番外側の縁をハイライト
export function shaded(c: Ctx, path: PathFn, ramp: Ramp, band = 2): void {
  c.save();
  c.beginPath();
  path(c, 0, 0);
  c.clip();
  c.fillStyle = use(ramp[0]);
  c.fillRect(-100, -100, 300, 300);
  c.beginPath();
  path(c, -band, -band);
  c.fillStyle = use(ramp[1]);
  c.fill();
  // 左上の帯：部品から、右下へずらした同じ形を除いた部分
  c.beginPath();
  c.rect(-100, -100, 300, 300);
  path(c, band, band);
  c.fillStyle = use(ramp[2]);
  c.fill("evenodd");
  // いちばん外側の細い縁だけハイライトにする
  c.beginPath();
  c.rect(-100, -100, 300, 300);
  path(c, Math.max(1, band * 0.5), Math.max(1, band * 0.5));
  c.fillStyle = use(ramp[3]);
  c.fill("evenodd");
  c.restore();
}

export const ellipsePath = (x: number, y: number, rx: number, ry: number): PathFn => (c, dx, dy) => {
  c.moveTo(x + dx + rx, y + dy);
  c.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
};

export const polyPath = (pts: readonly (readonly [number, number])[]): PathFn => (c, dx, dy) => {
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x + dx, y + dy) : c.lineTo(x + dx, y + dy)));
  c.closePath();
};

export function shadedEllipse(c: Ctx, x: number, y: number, rx: number, ry: number, ramp: Ramp, band = 2): void {
  shaded(c, ellipsePath(x, y, rx, ry), ramp, band);
}

export function shadedPoly(c: Ctx, pts: readonly (readonly [number, number])[], ramp: Ramp, band = 2): void {
  shaded(c, polyPath(pts), ramp, band);
}

// 単色の図形
export function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  c.fillStyle = use(color);
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

export function poly(c: Ctx, pts: readonly (readonly [number, number])[], color: string): void {
  c.fillStyle = use(color);
  c.beginPath();
  polyPath(pts)(c, 0, 0);
  c.fill();
}

// 1ドット単位の四角（目や小物などをくっきり置く）
// 縮めて描くときも、実際のマス目にぴったり合わせる（半端な位置だと形が崩れたり消えたりする）
export function px(c: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  const k = c.getTransform().a;
  const snap = (v: number) => Math.round(v * k) / k;
  const size = (v: number) => Math.max(1, Math.round(v * k)) / k;
  c.fillStyle = use(color);
  c.fillRect(snap(x), snap(y), size(w), size(h));
}

// 太さのある線（骨や杖など）
export function line(c: Ctx, x1: number, y1: number, x2: number, y2: number, width: number, color: string): void {
  c.strokeStyle = use(color);
  c.lineWidth = width;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const LINE_COLOR = "#141018"; // 主線（ほぼ黒。真っ黒より少し紫寄りで柔らかく見える）

export interface FinalizeOptions {
  outline?: "black" | "none";
  thickness?: number; // 主線の太さ（ドット）
}

// 図形の端のにじみ（半端な色・半透明）を消して、ドット絵にする。
// 1) 半透明は 50% を境に「塗る／塗らない」に分ける
// 2) 色は使った色のうち一番近い色に寄せる
// 3) 塗られた部分の外側に、黒い主線を thickness ドット分付ける（上下左右に広げる）
export function finalizePixels(data: Uint8ClampedArray, w: number, h: number, palette: string[], opts: FinalizeOptions = {}): void {
  const { outline = "black", thickness = 2 } = opts;
  const pal = palette.map(hexToRgb);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (data[o + 3] < 128 || pal.length === 0) {
      data[o + 3] = data[o + 3] < 128 ? 0 : data[o + 3];
      continue;
    }
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < pal.length; k++) {
      const d = (pal[k][0] - data[o]) ** 2 + (pal[k][1] - data[o + 1]) ** 2 + (pal[k][2] - data[o + 2]) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    }
    [data[o], data[o + 1], data[o + 2]] = pal[best];
    data[o + 3] = 255;
  }
  if (outline === "none") return;
  const [lr, lg, lb] = hexToRgb(LINE_COLOR);
  for (let t = 0; t < thickness; t++) {
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] === 255;
    const ring: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (solid(x, y)) continue;
        if (solid(x, y + 1) || solid(x, y - 1) || solid(x + 1, y) || solid(x - 1, y)) ring.push(y * w + x);
      }
    }
    for (const i of ring) data.set([lr, lg, lb, 255], i * 4);
  }
}

// 部品を1つずつ描いて主線を付け、本体に重ねる。
// 重なった部品どうしの境目にも主線が入るので、頭と体などがはっきり分かれて見える
// 絵は 64×64 の座標で描き、実際のマス目（例：32×32）に縮めてからドット絵にする。
// 主線の太さは、指定がなければ 64 マスで 2 ドット相当（32 マスなら 1 ドット）
export const DESIGN_SIZE = 64;

export function part(main: Ctx, draw: (c: Ctx) => void, opts: FinalizeOptions = {}): void {
  const { width, height } = main.canvas;
  const k = width / DESIGN_SIZE;
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const c = layer.getContext("2d")!;
  c.scale(k, k);
  beginPaint();
  draw(c);
  const img = c.getImageData(0, 0, width, height);
  finalizePixels(img.data, width, height, usedColors(), { thickness: Math.max(1, Math.round(2 * k)), ...opts });
  c.putImageData(img, 0, 0);
  main.drawImage(layer, 0, 0);
}

// 主線を付けない細部（目・模様など）
export function detail(main: Ctx, draw: (c: Ctx) => void): void {
  part(main, draw, { outline: "none" });
}
