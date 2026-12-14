// ステージの置物と道の絵。すべてキャンバスにコードで描く（画像ファイルなし）。
// 斜め上から見下ろした見た目で、(x, y) は置物の足元。
import { bezier, ROAD_WIDTH, type Prop, type PropType, type RoadSegment } from "./stageLayout";

type Ctx = CanvasRenderingContext2D;

function shadow(c: Ctx, x: number, y: number, rx: number, ry: number): void {
  c.fillStyle = "rgba(10,20,5,0.28)";
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function blob(c: Ctx, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function tree(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 4, y + 2, 30, 10);
  c.fillStyle = "#5a3f26";
  c.fillRect(x - 4, y - 22, 8, 24);
  const greens = [["#2f5a26", "#3f7531", "#5a9443"], ["#34602a", "#487d35", "#6b9e4a"], ["#2c5230", "#3d6e3e", "#5b8f55"]][v];
  blob(c, x, y - 38, 30, greens[0]);
  blob(c, x - 14, y - 34, 18, greens[0]);
  blob(c, x + 14, y - 36, 18, greens[0]);
  blob(c, x - 6, y - 44, 22, greens[1]);
  blob(c, x + 8, y - 40, 16, greens[1]);
  blob(c, x - 10, y - 50, 10, greens[2]);
  blob(c, x + 4, y - 54, 7, greens[2]);
}

function pine(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 3, y + 2, 22, 8);
  c.fillStyle = "#4e3622";
  c.fillRect(x - 3, y - 10, 6, 12);
  const tones = [["#1f4a2c", "#2d6339"], ["#23503a", "#336b48"], ["#1d4630", "#2a5d3e"]][v];
  for (let i = 0; i < 3; i++) {
    const top = y - 30 - i * 16;
    const w = 26 - i * 6;
    c.fillStyle = tones[0];
    c.beginPath();
    c.moveTo(x, top - 18);
    c.lineTo(x + w, top + 14);
    c.lineTo(x - w, top + 14);
    c.closePath();
    c.fill();
    c.fillStyle = tones[1];
    c.beginPath();
    c.moveTo(x, top - 18);
    c.lineTo(x - w * 0.15, top + 14);
    c.lineTo(x - w, top + 14);
    c.closePath();
    c.fill();
  }
}

function deadtree(c: Ctx, x: number, y: number): void {
  shadow(c, x + 3, y + 2, 18, 6);
  c.strokeStyle = "#4a3b2e";
  c.lineCap = "round";
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - 40);
  c.stroke();
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(x, y - 24); c.lineTo(x - 16, y - 40);
  c.moveTo(x, y - 32); c.lineTo(x + 14, y - 50);
  c.moveTo(x, y - 40); c.lineTo(x - 6, y - 56);
  c.stroke();
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 16, y - 40); c.lineTo(x - 22, y - 44);
  c.moveTo(x + 14, y - 50); c.lineTo(x + 20, y - 52);
  c.stroke();
}

function bush(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 2, y + 1, 16, 5);
  const g = ["#3a6a2e", "#41722f", "#355f33"][v];
  blob(c, x - 7, y - 7, 9, g);
  blob(c, x + 7, y - 7, 9, g);
  blob(c, x, y - 12, 10, g);
  blob(c, x - 3, y - 15, 5, "#5d9447");
  if (v === 1) { // 赤い実
    blob(c, x + 5, y - 10, 1.8, "#c0393b");
    blob(c, x - 6, y - 5, 1.8, "#c0393b");
    blob(c, x + 1, y - 17, 1.8, "#c0393b");
  }
}

function rock(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 2, y + 1, 14, 5);
  const base = ["#7c776b", "#6f6c66", "#857d6c"][v];
  c.fillStyle = base;
  c.beginPath();
  c.moveTo(x - 13, y);
  c.lineTo(x - 10, y - 12);
  c.lineTo(x - 1, y - 16);
  c.lineTo(x + 10, y - 11);
  c.lineTo(x + 13, y);
  c.closePath();
  c.fill();
  c.fillStyle = "rgba(255,250,235,0.18)";
  c.beginPath();
  c.moveTo(x - 10, y - 12);
  c.lineTo(x - 1, y - 16);
  c.lineTo(x + 3, y - 9);
  c.lineTo(x - 6, y - 7);
  c.closePath();
  c.fill();
  if (v === 2) blob(c, x + 6, y - 6, 3, "#6a8a45"); // 苔
}

function stump(c: Ctx, x: number, y: number): void {
  shadow(c, x + 2, y + 1, 12, 4);
  c.fillStyle = "#5e4329";
  c.fillRect(x - 9, y - 10, 18, 10);
  c.fillStyle = "#b08a5c";
  c.beginPath();
  c.ellipse(x, y - 10, 9, 4, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#8a6a44";
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(x, y - 10, 5, 2, 0, 0, Math.PI * 2);
  c.stroke();
}

function mushroom(c: Ctx, x: number, y: number, v: number): void {
  const cap = ["#b8423a", "#c9a25a", "#8a5a9e"][v];
  for (const [dx, dy, s] of [[-5, 0, 1], [4, 2, 0.8], [1, -4, 0.65]]) {
    const mx = x + dx, my = y + dy;
    c.fillStyle = "#e9dcc0";
    c.fillRect(mx - 1.5 * s, my - 6 * s, 3 * s, 6 * s);
    c.fillStyle = cap;
    c.beginPath();
    c.ellipse(mx, my - 6 * s, 5 * s, 3.5 * s, 0, Math.PI, 0);
    c.fill();
    if (v === 0) blob(c, mx - 1.5 * s, my - 8 * s, 0.9 * s, "#f3ead3");
  }
}

function flowers(c: Ctx, x: number, y: number, v: number): void {
  const colors = [["#e8e2c8", "#e0c45a"], ["#c77ba8", "#e8e2c8"], ["#8fa7e0", "#e0c45a"]][v];
  let s = (x * 13 + y * 7) | 0;
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 20;
    const fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d * 0.6;
    c.strokeStyle = "#4f7a35";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(fx, fy + 4);
    c.lineTo(fx, fy);
    c.stroke();
    blob(c, fx, fy, 2, colors[i % 2]);
  }
}

function pond(c: Ctx, x: number, y: number): void {
  c.fillStyle = "#5b5236";
  c.beginPath();
  c.ellipse(x, y, 40, 24, 0, 0, Math.PI * 2);
  c.fill();
  const g = c.createRadialGradient(x - 8, y - 6, 2, x, y, 36);
  g.addColorStop(0, "#5d8fa8");
  g.addColorStop(1, "#2e5568");
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y, 36, 20, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "rgba(220,240,250,0.35)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(x - 10, y - 6, 9, 3, 0, Math.PI * 1.1, Math.PI * 1.9);
  c.stroke();
  // 蓮の葉
  blob(c, x + 14, y + 6, 4, "#4f8a3e");
  blob(c, x + 20, y + 2, 3, "#5a9545");
}

function pillar(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 4, y + 2, 16, 5);
  const h = [44, 30, 18][v]; // 折れ具合
  c.fillStyle = "#8c8678";
  c.fillRect(x - 12, y - 6, 24, 6); // 台座
  c.fillStyle = "#a39d8d";
  c.fillRect(x - 8, y - 6 - h, 16, h);
  c.fillStyle = "rgba(0,0,0,0.15)";
  c.fillRect(x + 3, y - 6 - h, 5, h);
  c.fillStyle = "#b7b1a0";
  // 折れた上端はぎざぎざに
  c.beginPath();
  c.moveTo(x - 8, y - 6 - h);
  c.lineTo(x - 3, y - 10 - h);
  c.lineTo(x + 1, y - 5 - h);
  c.lineTo(x + 5, y - 9 - h);
  c.lineTo(x + 8, y - 6 - h);
  c.closePath();
  c.fill();
  blob(c, x - 6, y - 8, 3, "#6a8a45"); // 苔
}

function wall(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 4, y + 2, 40, 6);
  const heights = [[18, 26, 14, 22, 8], [10, 20, 24, 16, 12], [22, 14, 18, 8, 20]][v];
  const bw = 16;
  for (let i = 0; i < heights.length; i++) {
    const bx = x - 40 + i * bw;
    const h = heights[i];
    for (let row = 0; row * 8 < h; row++) {
      const shade = 140 + ((i * 7 + row * 13) % 4) * 8;
      c.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
      c.fillRect(bx + 1, y - 8 - row * 8, bw - 2, 7);
    }
  }
}

function grave(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x + 2, y + 1, 10, 4);
  c.fillStyle = "#4e5a3a"; // 土盛り
  c.beginPath();
  c.ellipse(x, y, 10, 4, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#9a9588";
  if (v === 2) { // 十字
    c.fillRect(x - 2.5, y - 22, 5, 22);
    c.fillRect(x - 8, y - 17, 16, 5);
  } else {
    c.beginPath();
    c.moveTo(x - 8, y - 1);
    c.lineTo(x - 8, y - 14);
    c.arc(x, y - 14, 8, Math.PI, 0);
    c.lineTo(x + 8, y - 1);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(x - 4, y - 14, 8, 1.5);
    c.fillRect(x - 3, y - 10, 6, 1.5);
    if (v === 1) { c.fillStyle = "rgba(0,0,0,0.3)"; c.fillRect(x + 2, y - 20, 1.5, 7); } // ひび
  }
}

function signpost(c: Ctx, x: number, y: number, flip: boolean): void {
  shadow(c, x + 2, y + 1, 8, 3);
  c.fillStyle = "#6b4a2c";
  c.fillRect(x - 2, y - 30, 4, 30);
  const d = flip ? -1 : 1;
  c.fillStyle = "#a07a4c";
  c.beginPath();
  c.moveTo(x - 10 * d, y - 30);
  c.lineTo(x + 10 * d, y - 30);
  c.lineTo(x + 15 * d, y - 25.5);
  c.lineTo(x + 10 * d, y - 21);
  c.lineTo(x - 10 * d, y - 21);
  c.closePath();
  c.fill();
  c.fillStyle = "#8a6438";
  c.beginPath();
  c.moveTo(x + 10 * d, y - 18);
  c.lineTo(x - 10 * d, y - 18);
  c.lineTo(x - 15 * d, y - 13.5);
  c.lineTo(x - 10 * d, y - 9);
  c.lineTo(x + 10 * d, y - 9);
  c.closePath();
  c.fill();
}

function cart(c: Ctx, x: number, y: number, flip: boolean): void {
  shadow(c, x, y + 2, 30, 7);
  c.save();
  c.translate(x, y);
  if (flip) c.scale(-1, 1);
  c.rotate(-0.12); // 片輪が外れて傾いている
  c.fillStyle = "#7a5534";
  c.fillRect(-24, -20, 44, 12);
  c.fillStyle = "#8f6640";
  c.fillRect(-24, -24, 44, 4);
  c.strokeStyle = "#5a3d22";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(20, -14);
  c.lineTo(34, -8); // 引き手
  c.stroke();
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(-14, -6, 7, 0, Math.PI * 2);
  c.stroke();
  c.restore();
  // 外れた車輪
  c.strokeStyle = "#5a3d22";
  c.lineWidth = 2.5;
  c.beginPath();
  c.ellipse(x + (flip ? -16 : 16), y + 4, 7, 3, 0, 0, Math.PI * 2);
  c.stroke();
}

function campfire(c: Ctx, x: number, y: number): void {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    blob(c, x + Math.cos(a) * 12, y + Math.sin(a) * 6, 3.5, "#7d786c");
  }
  c.fillStyle = "#2b231c";
  c.beginPath();
  c.ellipse(x, y, 8, 4, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#3b2a1d";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(x - 7, y + 1); c.lineTo(x + 6, y - 2);
  c.moveTo(x - 4, y - 3); c.lineTo(x + 5, y + 2);
  c.stroke();
  blob(c, x + 1, y - 1, 1.5, "#d0612e"); // 残り火
}

function fence(c: Ctx, x: number, y: number, v: number): void {
  shadow(c, x, y + 1, 36, 4);
  const posts = 5;
  const broken = v; // 何本目が倒れているか（0 は倒れていない）
  c.fillStyle = "#8a6a44";
  c.fillRect(x - 34, y - 14, 68, 3);
  c.fillRect(x - 34, y - 7, 68, 3);
  for (let i = 0; i < posts; i++) {
    const px = x - 32 + i * 16;
    if (broken && i === broken + 1) continue;
    c.fillStyle = "#6e5233";
    c.fillRect(px - 2, y - 18, 4, 18);
  }
}

function well(c: Ctx, x: number, y: number): void {
  shadow(c, x + 3, y + 2, 22, 7);
  c.fillStyle = "#8c8678";
  c.beginPath();
  c.ellipse(x, y - 4, 18, 8, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(x - 18, y - 16, 36, 12);
  c.fillStyle = "#a39d8d";
  c.beginPath();
  c.ellipse(x, y - 16, 18, 8, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1c2a30";
  c.beginPath();
  c.ellipse(x, y - 16, 13, 5, 0, 0, Math.PI * 2);
  c.fill();
  // 屋根
  c.fillStyle = "#5e4329";
  c.fillRect(x - 16, y - 40, 3, 24);
  c.fillRect(x + 13, y - 40, 3, 24);
  c.fillStyle = "#7a4a32";
  c.beginPath();
  c.moveTo(x - 22, y - 38);
  c.lineTo(x, y - 50);
  c.lineTo(x + 22, y - 38);
  c.closePath();
  c.fill();
}


// 割れた敷石を並べる。missing の割合で抜け（割れて無くなった石）を作る
function pavement(c: Ctx, x: number, y: number, w: number, h: number, seed: number, missing: number): void {
  let st = seed | 1;
  const r = () => ((st = (st * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const size = 18;
  for (let gy = 0; gy * size < h; gy++) {
    for (let gx = 0; gx * size < w; gx++) {
      // 外側ほど抜けやすくして、端が崩れた感じを出す
      const edge = Math.min(gx, gy, Math.floor(w / size) - 1 - gx, Math.floor(h / size) - 1 - gy);
      if (r() < missing + (edge === 0 ? 0.3 : 0)) continue;
      const sx = x - w / 2 + gx * size, sy = y - h / 2 + gy * size;
      const shade = 118 + Math.floor(r() * 26);
      c.fillStyle = `rgb(${shade},${shade - 4},${shade - 14})`;
      c.fillRect(sx + 1, sy + 1, size - 2, size - 2);
      c.fillStyle = "rgba(255,248,230,0.10)";
      c.fillRect(sx + 1, sy + 1, size - 2, 2);
      if (r() < 0.25) { // ひび
        c.strokeStyle = "rgba(40,35,25,0.45)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(sx + 3 + r() * 6, sy + 2);
        c.lineTo(sx + 6 + r() * 6, sy + size / 2);
        c.lineTo(sx + 2 + r() * 10, sy + size - 2);
        c.stroke();
      }
      if (r() < 0.12) blob(c, sx + size / 2, sy + size / 2, 2.5, "#6a8a45"); // 苔
    }
  }
}

function flagstones(c: Ctx, x: number, y: number, v: number): void {
  pavement(c, x, y, [72, 90, 54][v], [54, 54, 72][v], (x * 31 + y * 17) | 0, 0.25);
}

// 建物の跡：石床の上に、崩れた壁と角の柱
function ruin(c: Ctx, x: number, y: number, v: number): void {
  const w = 152, h = 116;
  pavement(c, x, y, w, h, (x * 13 + y * 29) | 0, 0.12);
  const left = x - w / 2, top = y - h / 2;
  // 奥の壁（崩れて高さがまちまち）
  const heights = [[26, 30, 18, 10, 0, 14, 24, 28], [12, 22, 28, 30, 20, 0, 0, 16], [30, 26, 0, 0, 12, 20, 28, 30]][v];
  const bw = w / heights.length;
  for (let i = 0; i < heights.length; i++) {
    for (let row = 0; row * 8 < heights[i]; row++) {
      const shade = 140 + ((i * 7 + row * 13) % 4) * 8;
      c.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
      c.fillRect(left + i * bw + 1, top - row * 8 - 7, bw - 2, 7);
    }
  }
  // 左右の壁（低い）
  for (const sx of [left - 6, left + w - 2]) {
    for (let i = 0; i < 5; i++) {
      if ((i + v) % 4 === 3) continue; // 崩れた所
      c.fillStyle = "#8c8678";
      c.fillRect(sx, top + i * (h / 5), 8, h / 5 - 2);
      c.fillStyle = "#a39d8d";
      c.fillRect(sx, top + i * (h / 5), 8, 3);
    }
  }
  pillar(c, left + 4, y + h / 2 + 2, (v + 1) % 3);
  pillar(c, left + w - 4, y + h / 2 + 2, (v + 2) % 3);
  // 崩れ落ちた石材
  rock(c, x + 20, y + 14, 1);
  rock(c, x - 34, y - 6, 0);
}

export function drawProp(c: Ctx, p: Prop): void {
  const { x, y, variant: v, flip } = p;
  const draw: Record<PropType, () => void> = {
    tree: () => tree(c, x, y, v),
    pine: () => pine(c, x, y, v),
    deadtree: () => deadtree(c, x, y),
    bush: () => bush(c, x, y, v),
    rock: () => rock(c, x, y, v),
    stump: () => stump(c, x, y),
    mushroom: () => mushroom(c, x, y, v),
    flowers: () => flowers(c, x, y, v),
    pond: () => pond(c, x, y),
    pillar: () => pillar(c, x, y, v),
    wall: () => wall(c, x, y, v),
    grave: () => grave(c, x, y, v),
    signpost: () => signpost(c, x, y, flip),
    cart: () => cart(c, x, y, flip),
    campfire: () => campfire(c, x, y),
    fence: () => fence(c, x, y, v),
    well: () => well(c, x, y),
    flagstones: () => flagstones(c, x, y, v),
    ruin: () => ruin(c, x, y, v),
  };
  draw[p.type]();
}

// 区画の境目では、隣の区画の道と少し重ねて継ぎ目を隠す
const EDGE_OVERLAP = 10;

function roadPath(c: Ctx, s: RoadSegment): void {
  const dx = s.control.x - s.from.x, dy = s.control.y - s.from.y;
  const len = Math.hypot(dx, dy) || 1;
  c.moveTo(s.from.x - (dx / len) * EDGE_OVERLAP, s.from.y - (dy / len) * EDGE_OVERLAP);
  c.lineTo(s.from.x, s.from.y);
  c.quadraticCurveTo(s.control.x, s.control.y, s.to.x, s.to.y);
}

function strokeRoad(c: Ctx, roads: RoadSegment[], width: number, color: string): void {
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = width;
  // 丸い端だと境目で2つの区画の端が重なって黒い丸が出るので、端は平らにする
  c.lineCap = "butt";
  for (const s of roads) {
    c.beginPath();
    roadPath(c, s);
    c.stroke();
  }
  // 合流点（行き止まりの丸い端も兼ねる）
  const hub = roads[0].to;
  c.beginPath();
  c.arc(hub.x, hub.y, width / 2, 0, Math.PI * 2);
  c.fill();
}

// 石畳の道。下地（目地の色）を太線で引き、その上に石を道に沿って並べる
export function drawRoads(c: Ctx, roads: RoadSegment[], rnd: () => number): void {
  if (roads.length === 0) return;
  // 縁の影は半透明だと境目の重なりで濃くなるので、不透明な色にする
  strokeRoad(c, roads, ROAD_WIDTH + 10, "#33452a");
  strokeRoad(c, roads, ROAD_WIDTH, "#3b3529");
  const half = ROAD_WIDTH / 2 - 5;
  for (const s of roads) {
    const steps = 48;
    for (let i = -1; i < steps; i++) { // i = -1 は境目の外側（重ねる部分）にも石を置く
      const t = (i + rnd() * 0.5) / steps;
      const p = bezier(s, Math.max(0, t));
      const q = bezier(s, Math.min(1, Math.max(0, t) + 0.01));
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      if (t < 0) { p.x += Math.cos(ang) * t * 200; p.y += Math.sin(ang) * t * 200; }
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      for (let k = 0; k < 4; k++) {
        const off = -half + ((k + 0.5) / 4) * half * 2 + (rnd() - 0.5) * 4;
        const sx = p.x + nx * off, sy = p.y + ny * off;
        const shade = 96 + Math.floor(rnd() * 24);
        c.fillStyle = `rgb(${shade},${shade - 6},${shade - 18})`;
        c.beginPath();
        c.ellipse(sx, sy, 6 + rnd() * 1.5, 5 + rnd(), ang, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgba(255,245,220,0.10)";
        c.beginPath();
        c.ellipse(sx - 1, sy - 1.5, 3, 1.5, ang, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
}
