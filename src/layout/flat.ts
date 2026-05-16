import fs from "fs";
import path from "path";
import { drive_v3 } from "googleapis";
import { GameConfig, SaveGroup } from "../types";
import { DriveGroup, SaveLayout } from "./types";

export class FlatLayout implements SaveLayout {
  constructor(private readonly cfg: GameConfig) {}

  listLocalGroups(): SaveGroup[] {
    if (!fs.existsSync(this.cfg.localSavesDir)) return [];

    const files = fs
      .readdirSync(this.cfg.localSavesDir)
      .filter((f) =>
        this.cfg.saveExtensions.some((ext) => f.toLowerCase().endsWith(ext))
      );

    return [{ character: undefined, localDir: this.cfg.localSavesDir, files }];
  }

  watchPatterns(): string[] {
    return this.cfg.saveExtensions.map((ext) =>
      path.join(this.cfg.localSavesDir, `*${ext}`)
    );
  }

  characterFromWatchPath(_filePath: string): string | undefined {
    return undefined;
  }

  async listDriveGroups(
    _drive: drive_v3.Drive,
    gameId: string
  ): Promise<DriveGroup[]> {
    return [{ character: undefined, folderId: gameId }];
  }
}
