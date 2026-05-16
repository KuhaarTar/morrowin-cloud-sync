import { drive_v3 } from "googleapis";
import fs from "fs";
import path from "path";
import { getDrive } from "./client";
import { getTargetFolderId } from "./folders";
import { escapeDriveQuery } from "./query";

/** List files in a Drive folder. Returns name→id map. */
export async function listDriveFiles(
  drive: drive_v3.Drive,
  folderId: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${escapeDriveQuery(folderId)}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`,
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

export async function downloadFile(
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
      .on("finish", () => {
        console.log(`⬇️  Downloaded: ${label}`);
        resolve();
      })
      .on("error", reject);
  });
}
