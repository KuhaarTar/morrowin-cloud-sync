import { GameConfig } from "./types";

// Switch between "openmw" and "morrowind" here
export type GameMode = "openmw" | "morrowind";
export const GAME_MODE: GameMode = "openmw";

const localSaveDirs: Record<GameMode, string> = {
  openmw: "",
  morrowind: "",
}

const configs: Record<GameMode, GameConfig> = {
  openmw: {
    // Root saves folder — subfolders per character live inside
    localSavesDir: localSaveDirs.openmw,

    // On Drive: MorrowindSaves/OpenMW/<character>/save.omwsave
    driveFolderName: "MorrowindSaves",
    driveSubfolder: "OpenMW",

    saveExtensions: [".omwsave"],

    // OpenMW saves per-character in subfolders — sync them all recursively
    recursive: true,

    watchDebounceMs: 2000,
  },

  morrowind: {
    // Vanilla Morrowind — flat saves folder, no subfolders
    localSavesDir: localSaveDirs.morrowind,

    // On Drive: MorrowindSaves/Morrowind/save.ess
    driveFolderName: "MorrowindSaves",
    driveSubfolder: "Morrowind",

    saveExtensions: [".ess", ".bak"],

    recursive: false,

    watchDebounceMs: 2000,
  },
};

export const config: GameConfig = configs[GAME_MODE];
