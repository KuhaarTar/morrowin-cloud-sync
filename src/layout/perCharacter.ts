import fs from "fs";
import path from "path";
import { drive_v3 } from "googleapis";
import { GameConfig, SaveGroup } from "../types";
import { listDriveSubfolders } from "../drive/folders";
import { DriveGroup, SaveLayout } from "./types";

export class PerCharacterLayout implements SaveLayout {
  constructor(private readonly cfg: GameConfig) {}

  listLocalGroups(): SaveGroup[] {
    if (!fs.existsSync(this.cfg.localSavesDir)) return [];

    const characters = fs
      .readdirSync(this.cfg.localSavesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    return characters.map((character) => {
      const charDir = path.join(this.cfg.localSavesDir, character);
      const files = fs
        .readdirSync(charDir)
        .filter((f) =>
          this.cfg.saveExtensions.some((ext) => f.toLowerCase().endsWith(ext))
        );
      return { character, localDir: charDir, files };
    });
  }

  watchPatterns(): string[] {
    return this.cfg.saveExtensions.map((ext) =>
      path.join(this.cfg.localSavesDir, "**", `*${ext}`)
    );
  }

  characterFromWatchPath(filePath: string): string | undefined {
    const rel = path.relative(this.cfg.localSavesDir, filePath);
    const parts = rel.split(path.sep);
    return parts.length >= 2 ? parts[0] : undefined;
  }

  async listDriveGroups(
    drive: drive_v3.Drive,
    gameId: string
  ): Promise<DriveGroup[]> {
    const subfolders = await listDriveSubfolders(drive, gameId);
    return Array.from(subfolders.entries()).map(([character, folderId]) => ({
      character,
      folderId,
    }));
  }
}
