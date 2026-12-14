import Phaser from "phaser";
import { GameScene } from "./game/GameScene";
import { setupSpeedButton } from "./game/speed";
import { setupTouchStick } from "./game/touch";
import { setupBiasPanel } from "./ui/biasPanel";
import { setupWeaponLogPanel } from "./ui/weaponLogPanel";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#1a1d26",
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [GameScene],
});

setupBiasPanel();
setupWeaponLogPanel();
setupSpeedButton(document.getElementById("speed-toggle") as HTMLButtonElement);
setupTouchStick(document.getElementById("game")!);
