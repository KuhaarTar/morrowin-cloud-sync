import { GameConfig } from "../types";
import { FlatLayout } from "./flat";
import { PerCharacterLayout } from "./perCharacter";
import { SaveLayout } from "./types";

export { SaveLayout, DriveGroup } from "./types";

export function getLayout(cfg: GameConfig): SaveLayout {
  return cfg.recursive ? new PerCharacterLayout(cfg) : new FlatLayout(cfg);
}
