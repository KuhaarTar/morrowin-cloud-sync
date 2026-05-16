import { drive_v3 } from "googleapis";
import { config } from "../config";
import { escapeDriveQuery } from "./query";

/** Find or create a Drive folder by name under a given parent. Returns its ID. */
export async function getOrCreateDriveFolder(
  drive: drive_v3.Drive,
  name: string,
  parentId?: string
): Promise<string> {
  const parentQuery = parentId
    ? ` and '${escapeDriveQuery(parentId)}' in parents`
    : "";
  const res = await drive.files.list({
    q: `name='${escapeDriveQuery(name)}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentQuery}`,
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

const targetFolderCache = new Map<string, string>();

/** Get or create the full folder path on Drive. Returns the deepest folder ID.
 *  Path: <driveFolderName> / <driveSubfolder> / <character> (optional)
 *  Cached per-process so watch mode doesn't re-list the tree on every save.
 */
export async function getTargetFolderId(
  drive: drive_v3.Drive,
  characterFolder?: string
): Promise<string> {
  const key = characterFolder ?? "__root__";
  const cached = targetFolderCache.get(key);
  if (cached) return cached;

  const rootId = await getOrCreateDriveFolder(drive, config.driveFolderName);
  const gameId = await getOrCreateDriveFolder(drive, config.driveSubfolder, rootId);
  const id = characterFolder
    ? await getOrCreateDriveFolder(drive, characterFolder, gameId)
    : gameId;

  targetFolderCache.set(key, id);
  return id;
}

/** List subfolders in a Drive folder. Returns name→id map. */
export async function listDriveSubfolders(
  drive: drive_v3.Drive,
  folderId: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const res = await drive.files.list({
    q: `'${escapeDriveQuery(folderId)}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: "files(id, name)",
    spaces: "drive",
  });
  for (const file of res.data.files ?? []) {
    if (file.name && file.id) map.set(file.name, file.id);
  }
  return map;
}
