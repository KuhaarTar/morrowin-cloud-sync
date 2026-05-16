#!/usr/bin/env node
import { program } from "commander";
import { uploadSaves } from "./commands/upload";
import { downloadSaves } from "./commands/download";
import { watchSaves } from "./commands/watch";

program
  .name("morrsync")
  .description("☁️  Morrowind cloud save sync via Google Drive")
  .version("1.0.0");

program
  .command("upload")
  .description("Upload all local saves to Google Drive")
  .action(async () => {
    console.log("⬆️  Uploading saves to Google Drive...");
    await uploadSaves();
    console.log("✅ Upload complete.");
  });

program
  .command("download")
  .description("Download all saves from Google Drive to local folder")
  .action(async () => {
    console.log("⬇️  Downloading saves from Google Drive...");
    await downloadSaves();
    console.log("✅ Download complete.");
  });

program
  .command("watch")
  .description("Watch local save folder and auto-upload on changes")
  .action(async () => {
    console.log("👁️  Watching for save changes... (Ctrl+C to stop)");
    await watchSaves();
  });

program.parse();
