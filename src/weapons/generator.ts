import { balance } from "./balance";
import { mockWeaponJson } from "./mock";
import { validateSpec } from "./schema";
import type { WeaponSpec } from "./schema";

// 言葉 → 武器。フェーズ2はモックのみ。フェーズ3で LLM 中継をここに足す。
export async function generateWeapon(input: string): Promise<WeaponSpec> {
  const spec = validateSpec(mockWeaponJson(input));
  // モック自体の検証失敗は起きない想定だが、念のため最小の武器を返す
  return balance(spec ?? STARTER_WEAPON);
}

// 開始時から持っている武器
export const STARTER_WEAPON: WeaponSpec = balance({
  key: "magic_bolt",
  name: "マジックボルト",
  description: "一番近い敵に魔法の弾を撃つ",
  archetype: "projectile",
  element: "none",
  damage: 10,
  cooldown: 0.8,
  count: 1,
  speed: 420,
  pierce: 1,
  area: 1,
  onHit: [],
});
