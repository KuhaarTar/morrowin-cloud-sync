import { google, drive_v3 } from "googleapis";
import fs from "fs";
import path from "path";
import { getAuthClient } from "./auth";
import { config } from "./config";

// ─── Helpers ────────────────────────────────────────────────────────────────

async function getDrive() {
  const auth = await getAuthClient();
  return google.drive({ version: "v3", auth });
}

/** Find or create a Drive folder by name under a given parent. Returns its ID. */
async function getOrCreateDriveFolder(
  drive: drive_v3.Drive,
  name: string,
  parentId?: string
): Promise<string> {
  const parentQuery = parentId ? ` and '${parentId}' in parents` : "";
  const res = await drive.files.list({
    q: `name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentQuery}`,
    fields: "files(id, name)",
    spaces: "drive",
  });

  if (res.data.files && res.data.files.length > 0) {
    return res.data.files[0].id!;
  }

  const folder = await drive.files.create({
    requestBody: {
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    },
    fields: "id",
  });
  console.log(`📁 Created Drive folder: ${name}`);
  return folder.data.id!;
}

/** Get or create the full folder path on Drive. Returns the deepest folder ID.
 *  Path: MorrowindSaves / OpenMW (or Morrowind) / <character> (optional)
 */
async function getTargetFolderId(
  drive: drive_v3.Drive,
  characterFolder?: string
): Promise<string> {
  const rootId = await getOrCreateDriveFolder(drive, config.driveFolderName);
  const gameId = await getOrCreateDriveFolder(drive, config.driveSubfolder, rootId);
  if (characterFolder) {
    return getOrCreateDriveFolder(drive, characterFolder, gameId);
  }
  return gameId;
}

/** List files in a Drive folder. Returns name→id map. */
async function listDriveFiles(
  drive: drive_v3.Drive,
  folderId: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`,
      fields: "nextPageToken, files(id, name)",
      spaces: "drive",
      pageToken,
    });
    for (const file of res.data.files ?? []) {
      if (file.name && file.id) map.set(file.name, file.id);
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return map;
}

/** List subfolders in a Drive folder. Returns name→id map. */
async function listDriveSubfolders(
  drive: drive_v3.Drive,
  folderId: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const res = await drive.files.list({
    q: `'${folderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: "files(id, name)",
    spaces: "drive",
  });
  for (const file of res.data.files ?? []) {
    if (file.name && file.id) map.set(file.name, file.id);
  }
  return map;
}

// ─── Upload ──────────────────────────────────────────────────────────────────

/**
 * Upload a single file to Drive.
 * characterFolder: subfolder name (character name for OpenMW, undefined for vanilla)
 */
export async function uploadFile(
  filePath: string,
  characterFolder?: string
): Promise<void> {
  const drive = await getDrive();
  const folderId = await getTargetFolderId(drive, characterFolder);
  const existingFiles = await listDriveFiles(drive, folderId);

  const fileName = path.basename(filePath);
  const media = {
    mimeType: "application/octet-stream",
    body: fs.createReadStream(filePath),
  };

  const label = characterFolder ? `${characterFolder}/${fileName}` : fileName;

  if (existingFiles.has(fileName)) {
    await drive.files.update({ fileId: existingFiles.get(fileName)!, media });
    console.log(`🔄 Updated: ${label}`);
  } else {
    await drive.files.create({
      requestBody: { name: fileName, parents: [folderId] },
      media,
      fields: "id",
    });
    console.log(`⬆️  Uploaded: ${label}`);
  }
}

/** Upload all local saves to Drive, preserving character subfolders for OpenMW. */
export async function uploadSaves(): Promise<void> {
  if (!fs.existsSync(config.localSavesDir)) {
    throw new Error(`Save folder not found: ${config.localSavesDir}`);
  }

  if (config.recursive) {
    // OpenMW: iterate character subfolders
    const characters = fs
      .readdirSync(config.localSavesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    if (characters.length === 0) {
      console.log("⚠️  No character folders found.");
      return;
    }

    for (const character of characters) {
      const charDir = path.join(config.localSavesDir, character);
      const files = fs
        .readdirSync(charDir)
        .filter((f) =>
          config.saveExtensions.some((ext) => f.toLowerCase().endsWith(ext))
        );

      console.log(`\n👤 Character: ${character} (${files.length} save(s))`);
      for (const file of files) {
        await uploadFile(path.join(charDir, file), character);
      }
    }
  } else {
    // Vanilla Morrowind: flat folder
    const files = fs
      .readdirSync(config.localSavesDir)
      .filter((f) =>
        config.saveExtensions.some((ext) => f.toLowerCase().endsWith(ext))
      );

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

// ─── Download ────────────────────────────────────────────────────────────────

/** Download all saves from Drive, restoring character subfolders for OpenMW. */
export async function downloadSaves(): Promise<void> {
  const drive = await getDrive();
  const rootId = await getOrCreateDriveFolder(drive, config.driveFolderName);
  const gameId = await getOrCreateDriveFolder(drive, config.driveSubfolder, rootId);

  if (config.recursive) {
    // OpenMW: download per character subfolder
    const subfolders = await listDriveSubfolders(drive, gameId);

    if (subfolders.size === 0) {
      console.log("⚠️  No character folders found on Drive.");
      return;
    }

    for (const [character, folderId] of subfolders.entries()) {
      const charDir = path.join(config.localSavesDir, character);
      fs.mkdirSync(charDir, { recursive: true });

      const files = await listDriveFiles(drive, folderId);
      console.log(`\n👤 Character: ${character} (${files.size} save(s))`);

      for (const [fileName, fileId] of files.entries()) {
        await downloadFile(drive, fileId, path.join(charDir, fileName), `${character}/${fileName}`);
      }
    }
  } else {
    // Vanilla Morrowind: flat
    const files = await listDriveFiles(drive, gameId);

    if (files.size === 0) {
      console.log("⚠️  No save files found on Google Drive.");
      return;
    }

    fs.mkdirSync(config.localSavesDir, { recursive: true });
    console.log(`Found ${files.size} save file(s) on Drive.`);

    for (const [fileName, fileId] of files.entries()) {
      await downloadFile(drive, fileId, path.join(config.localSavesDir, fileName), fileName);
    }
  }
}

async function downloadFile(
  drive: drive_v3.Drive,
  fileId: string,
  destPath: string,
  label: string
): Promise<void> {
  const dest = fs.createWriteStream(destPath);
  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "stream" }
  );
  await new Promise<void>((resolve, reject) => {
    (res.data as NodeJS.ReadableStream)
      .pipe(dest)
      .on("finish", () => { console.log(`⬇️  Downloaded: ${label}`); resolve(); })
      .on("error", reject);
  });
}