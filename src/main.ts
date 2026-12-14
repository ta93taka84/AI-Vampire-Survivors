import Phaser from "phaser";
import { GameScene } from "./game/GameScene";
import { setupTouchStick } from "./game/touch";
import { setupBiasPanel } from "./ui/biasPanel";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#1a1d26",
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  scene: [GameScene],
});

setupBiasPanel();
setupTouchStick(document.getElementById("game")!);
