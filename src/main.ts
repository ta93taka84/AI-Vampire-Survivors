import Phaser from "phaser";
import { GameScene } from "./game/GameScene";
import { setupSpeedButton } from "./game/speed";
import { setupTouchStick } from "./game/touch";
import { setupBiasPanel } from "./ui/biasPanel";
import { setupTapGuard } from "./ui/tapGuard";
import { setupWeaponLogPanel } from "./ui/weaponLogPanel";
import { loadSandbox } from "./weapons/script/sandbox";

// 武器のコードを動かす箱（QuickJS）を読み込んでからゲームを始める（最初の武器から箱を使うため）
void loadSandbox().then(() => new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#1a1d26",
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [GameScene],
}));

setupBiasPanel();
setupWeaponLogPanel();
setupSpeedButton(document.getElementById("speed-toggle") as HTMLButtonElement);
setupTouchStick(document.getElementById("game")!);
setupTapGuard();
