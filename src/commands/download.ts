import fs from "fs";
import path from "path";
import { config } from "../config";
import { getDrive } from "../drive/client";
import { downloadFile, listDriveFiles } from "../drive/files";
import { getTargetFolderId } from "../drive/folders";
import { getLayout } from "../layout";

export async function downloadSaves(): Promise<void> {
  const drive = await getDrive();
  const gameId = await getTargetFolderId(drive);
  const layout = getLayout(config);
  const driveGroups = await layout.listDriveGroups(drive, gameId);

  if (config.recursive) {
    if (driveGroups.length === 0) {
      console.log("⚠️  No character folders found on Drive.");
      return;
    }

    for (const { character, folderId } of driveGroups) {
      const charDir = path.join(config.localSavesDir, character!);
      fs.mkdirSync(charDir, { recursive: true });

      const files = await listDriveFiles(drive, folderId);
      console.log(`\n👤 Character: ${character} (${files.size} save(s))`);

      for (const [fileName, fileId] of files.entries()) {
        await downloadFile(
          drive,
          fileId,
          path.join(charDir, fileName),
          `${character}/${fileName}`
        );
      }
    }
  } else {
    const { folderId } = driveGroups[0];
    const files = await listDriveFiles(drive, folderId);

    if (files.size === 0) {
      console.log("⚠️  No save files found on Google Drive.");
      return;
    }

    fs.mkdirSync(config.localSavesDir, { recursive: true });
    console.log(`Found ${files.size} save file(s) on Drive.`);

    for (const [fileName, fileId] of files.entries()) {
      await downloadFile(
        drive,
        fileId,
        path.join(config.localSavesDir, fileName),
        fileName
      );
    }
  }
}
