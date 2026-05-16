import { drive_v3 } from "googleapis";
import { SaveGroup } from "../types";

export interface DriveGroup {
  character?: string;
  folderId: string;
}

export interface SaveLayout {
  /** Scan localSavesDir and return one group per upload unit. */
  listLocalGroups(): SaveGroup[];

  /** Chokidar glob(s) for watch mode. */
  watchPatterns(): string[];

  /** Given a path emitted by chokidar, derive the character folder (if any). */
  characterFromWatchPath(filePath: string): string | undefined;

  /** Resolve the per-group Drive folder under `gameId`. */
  listDriveGroups(
    drive: drive_v3.Drive,
    gameId: string
  ): Promise<DriveGroup[]>;
}
