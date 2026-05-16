import fs from "fs";
import path from "path";
import { config } from "../config";
import { uploadFile } from "../drive/files";
import { getLayout } from "../layout";

export async function uploadSaves(): Promise<void> {
  if (!fs.existsSync(config.localSavesDir)) {
    throw new Error(`Save folder not found: ${config.localSavesDir}`);
  }

  const layout = getLayout(config);
  const groups = layout.listLocalGroups();

  if (config.recursive) {
    if (groups.length === 0) {
      console.log("⚠️  No character folders found.");
      return;
    }

    for (const group of groups) {
      console.log(`\n👤 Character: ${group.character} (${group.files.length} save(s))`);
      for (const file of group.files) {
        await uploadFile(path.join(group.localDir, file), group.character);
      }
    }
  } else {
    const files = groups[0]?.files ?? [];

    if (files.length === 0) {
      console.log("⚠️  No save files found locally.");
      return;
    }

    console.log(`Found ${files.length} save file(s).`);
    for (const file of files) {
      await uploadFile(path.join(config.localSavesDir, file));
    }
  }
}
