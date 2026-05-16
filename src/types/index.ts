export type GameMode = "openmw" | "morrowind";

export interface GameConfig {
    localSavesDir: string;
    driveFolderName: string;
    driveSubfolder: string;
    saveExtensions: string[];
    recursive: boolean;
    watchDebounceMs: number;
}

export interface SaveGroup {
    character?: string;
    localDir: string;
    files: string[];
}
