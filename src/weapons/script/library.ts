// 手書きの基本武器。最初の武器と、Claude が使えないときの代わり（言葉のハッシュで選ぶ）。
// 強さの目標（sim.ts の TARGET）もこれらで合わせる。
export interface LibraryWeapon {
  key: string;
  name: string;
  description: string;
  effect: string;
  color: string;
  glyph: string;
  cooldown: number;
  might: number; // 1〜5：言葉の強さ（Claude が付けるものと同じ尺度）
  code: string;
}

export const STARTER: LibraryWeapon = {
  key: "word_spark",
  name: "言の葉",
  description: "旅の魔法使いが最初に覚える、言葉を小さな光にして飛ばす術。",
  effect: "近くの敵へ「言」の字を2つ飛ばす",
  color: "#9fd8ff",
  glyph: "言",
  cooldown: 1.0,
  might: 2,
  code: `weapon.fire = function (g) {
  var es = g.enemies(2);
  for (var i = 0; i < 2; i++) {
    var e = es[i] || es[0];
    g.shot({ toward: e ? e.id : undefined, speed: 380, radius: 7, life: 1.4, damage: 1, shape: "glyph", glyph: "言" });
  }
};`,
};

export const LIBRARY: LibraryWeapon[] = [
  {
    key: "shadow_stitch", name: "影縫い", description: "影を針で縫い留め、敵の足を止める。",
    effect: "近くの敵を線で貫き、少しの間動けなくする", color: "#8a7dff", glyph: "縫", cooldown: 1.4, might: 3,
    code: `weapon.fire = function (g) {
  var es = g.enemies(3);
  for (var i = 0; i < es.length; i++) g.line({ toward: es[i].id, length: 260, width: 6, damage: 0.8, mark: { kind: "stop", name: "縫い", seconds: 0.6 } });
};`,
  },
  {
    key: "whirlpool", name: "渦潮", description: "足元に渦を呼び、敵を中心へ引きずり込む。",
    effect: "敵の群れに渦を置き、引き寄せながら削る", color: "#3fb6c9", glyph: "渦", cooldown: 3.0, might: 3,
    code: `weapon.fire = function (g) {
  var e = g.enemies(1)[0];
  if (!e) return;
  g.field({ x: e.x, y: e.y, follow: false, radius: 90, life: 2.5, damage: 1.6, mark: { kind: "pull", name: "渦", seconds: 0.5, power: 0.6, x: e.x, y: e.y } });
};`,
  },
  {
    key: "falling_star", name: "星落とし", description: "夜空から星をひとつずつ摘み、敵の頭上へ落とす。",
    effect: "敵の足元に星が落ち、少し遅れて弾ける", color: "#ffd35a", glyph: "星", cooldown: 1.6, might: 3,
    code: `weapon.fire = function (g) {
  var es = g.enemies(8);
  for (var i = 0; i < 3 && es.length; i++) {
    var e = es[Math.floor(Math.random() * es.length)];
    g.shot({ x: e.x, y: e.y, motion: "fall", life: 0.6, radius: 10, shape: "glyph", glyph: "★", burst: { radius: 60, damage: 2.2 } });
  }
};`,
  },
  {
    key: "blood_pact", name: "血の契約", description: "自らの血を差し出す代わりに、刃を呼ぶ。",
    effect: "撃つたびに HP を払い、周りを強い刃が回る", color: "#d0344b", glyph: "契", cooldown: 2.5, might: 4,
    code: `weapon.fire = function (g) {
  if (g.player.hp > 20) g.pay(3);
  for (var i = 0; i < 3; i++) g.shot({ motion: "orbit", angle: i * 2.094, orbitRadius: 80, spin: 4, life: 2.4, radius: 12, damage: 1.5, rehit: 0.4, shape: "glyph", glyph: "刃" });
};`,
  },
  {
    key: "echo_bell", name: "響きの鈴", description: "鈴の音を敵に刻み、倒れた者から音が広がる。",
    effect: "当てた敵に「響」を刻む。響のある敵が倒れると周りが弾ける", color: "#c9a3ff", glyph: "響", cooldown: 1.2, might: 3,
    code: `weapon.fire = function (g) {
  var e = g.enemies(1)[0];
  if (e) g.shot({ toward: e.id, speed: 320, radius: 8, life: 1.5, pierce: 1, damage: 0.8, shape: "ring", mark: { kind: "tag", name: "響", seconds: 4 } });
};
weapon.kill = function (g, e) {
  if (e.marks["響"]) g.burst({ x: e.x, y: e.y, radius: 70, damage: 1.5 });
};`,
  },
  {
    key: "headwind", name: "逆風", description: "身にまとった風が、近づく者を押し返す。",
    effect: "主人公の周りに風が吹き、敵を押し返して削る", color: "#bfe8d0", glyph: "風", cooldown: 0.5, might: 2,
    code: `weapon.tick = function (g) {
  if (g.mine === 0) g.field({ radius: 85, life: 3, damage: 0.9 });
};
weapon.fire = function (g) {
  var es = g.enemies(8);
  for (var i = 0; i < es.length; i++) if (es[i].dist < 95) g.mark(es[i].id, { kind: "push", name: "風", seconds: 0.3, power: 0.8 });
};`,
  },
  {
    key: "rot_mist", name: "朽ちの霧", description: "触れたものをゆっくり朽ちさせる霧を撒く。",
    effect: "霧の中の敵に、重なるほど強い継続ダメージ", color: "#7fbf4a", glyph: "霧", cooldown: 2.2, might: 3,
    code: `weapon.fire = function (g) {
  var e = g.enemies(1)[0];
  var x = e ? e.x : g.player.x, y = e ? e.y : g.player.y;
  g.field({ x: x, y: y, follow: false, radius: 80, life: 3, damage: 0, mark: { kind: "dot", name: "朽ち", seconds: 2, power: 0.5, stacks: 1 } });
};`,
  },
  {
    key: "moon_ring", name: "月の輪", description: "欠けた月の輪を投げ、行きと帰りで二度斬る。",
    effect: "輪が飛んで戻り、行きも帰りも敵を斬る", color: "#e8e3c8", glyph: "月", cooldown: 1.5, might: 3,
    code: `weapon.fire = function (g) {
  var es = g.enemies(2);
  for (var i = 0; i < es.length; i++) g.shot({ toward: es[i].id, motion: "boomerang", speed: 360, life: 1.6, radius: 12, pierce: 10, damage: 1, shape: "ring" });
};
// 縫い留められた・凍えた敵（影縫い・凍える吐息の印）には、月光の焼きが残る
weapon.hit = function (g, e) {
  if (e.marks["縫い"] || e.marks["凍え"]) g.mark(e.id, { kind: "dot", name: "月光", seconds: 1.5, power: 0.6 });
};`,
  },
  {
    key: "seed_spiral", name: "螺旋の種", description: "種が渦を巻いて芽吹き、周りへ広がっていく。",
    effect: "主人公から種が渦巻き状に広がる", color: "#9ad06a", glyph: "種", cooldown: 1.8, might: 2,
    code: `weapon.fire = function (g) {
  for (var i = 0; i < 6; i++) g.shot({ motion: "spiral", angle: i * 1.047, speed: 110, spin: 2.5, life: 2.2, radius: 8, pierce: 2, damage: 0.9, shape: "glyph", glyph: "種" });
};
// 朽ちかけた敵（朽ちの霧の印）に当たると、朽ちを1つ重ねる
weapon.hit = function (g, e) {
  if (e.marks["朽ち"]) g.mark(e.id, { kind: "dot", name: "朽ち", seconds: 2, power: 0.5, stacks: 1 });
};`,
  },
  {
    key: "prayer", name: "祈り", description: "傷つくたびに祈りが届き、傷を癒やし敵を脆くする。",
    effect: "ダメージを受けると回復し、近くの敵を脆くして光で撃つ", color: "#fff2b0", glyph: "祈", cooldown: 1.3, might: 2,
    code: `weapon.hurt = function (g, amount) {
  g.heal(Math.min(4, amount));
  var es = g.enemies(4);
  for (var i = 0; i < es.length; i++) g.mark(es[i].id, { kind: "weak", name: "祈り", seconds: 3, power: 0.4 });
};
weapon.fire = function (g) {
  var e = g.enemies(1)[0];
  if (e) g.shot({ toward: e.id, motion: "homing", speed: 300, turn: 5, radius: 7, life: 2, damage: 1.2, shape: "dot", mark: { kind: "weak", name: "祈り", seconds: 2, power: 0.25 } });
};`,
  },
  {
    key: "frost_breath", name: "凍える吐息", description: "冷たい息を前に吹き、触れた敵の動きを鈍らせる。",
    effect: "進む向きへ冷たい帯を吹き、敵を遅くする", color: "#a8e0ff", glyph: "氷", cooldown: 0.9, might: 2,
    code: `weapon.fire = function (g) {
  var p = g.player;
  var e = g.enemies(1)[0];
  var a = e && !p.moving ? Math.atan2(e.y - p.y, e.x - p.x) : Math.atan2(p.dirY, p.dirX);
  g.line({ angle: a, length: 220, width: 30, damage: 0.9, mark: { kind: "slow", name: "凍え", seconds: 1.5, power: 0.5 } });
};`,
  },
];

// 言葉 → 代わりの武器（同じ言葉なら同じ武器）
export function pickFallback(hash: number): LibraryWeapon {
  return LIBRARY[Math.abs(hash) % LIBRARY.length];
}
