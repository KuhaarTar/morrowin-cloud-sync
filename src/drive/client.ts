import { google, drive_v3 } from "googleapis";
import { getAuthClient } from "../auth";

let cached: drive_v3.Drive | null = null;

export async function getDrive(): Promise<drive_v3.Drive> {
  if (cached) return cached;
  const auth = await getAuthClient();
  cached = google.drive({ version: "v3", auth });
  return cached;
}
