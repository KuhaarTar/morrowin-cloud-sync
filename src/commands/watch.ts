import chokidar from "chokidar";
import path from "path";
import { config } from "../config";
import { uploadFile } from "../drive/files";
import { getLayout } from "../layout";

export async function watchSaves(): Promise<void> {
  const { localSavesDir, saveExtensions, watchDebounceMs, recursive } = config;
  const layout = getLayout(config);
  const pattern = layout.watchPatterns();

  console.log(`📂 Watching: ${localSavesDir}`);
  console.log(`🎯 Extensions: ${saveExtensions.join(", ")}`);
  console.log(`📁 Recursive (per-character): ${recursive}\n`);

  const pending = new Map<string, ReturnType<typeof setTimeout>>();

  const handleChange = (filePath: string, event: string) => {
    if (pending.has(filePath)) clearTimeout(pending.get(filePath)!);

    const timer = setTimeout(async () => {
      pending.delete(filePath);

      const characterFolder = layout.characterFromWatchPath(filePath);
      const label = characterFolder
        ? `${characterFolder}/${path.basename(filePath)}`
        : path.basename(filePath);

      console.log(`[${new Date().toLocaleTimeString()}] 💾 ${event}: ${label}`);
      try {
        await uploadFile(filePath, characterFolder);
      } catch (err) {
        console.error(`❌ Upload failed for ${label}:`, err);
      }
    }, watchDebounceMs);

    pending.set(filePath, timer);
  };

  chokidar
    .watch(pattern, {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 1000,
        pollInterval: 200,
      },
    })
    .on("add", (p) => handleChange(p, "New save"))
    .on("change", (p) => handleChange(p, "Save updated"))
    .on("error", (err) => console.error("Watcher error:", err));

  await new Promise(() => {});
}
