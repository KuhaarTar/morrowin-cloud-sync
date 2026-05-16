import chokidar from "chokidar";
import path from "path";
import { uploadFile } from "./sync";
import { config } from "./config";

export async function watchSaves(): Promise<void> {
  const { localSavesDir, saveExtensions, watchDebounceMs, recursive } = config;

  // For OpenMW: watch **/<character>/*.omwsave recursively
  // For vanilla: watch flat /*.ess, /*.bak
  const pattern = saveExtensions.map((ext) =>
    recursive
      ? path.join(localSavesDir, "**", `*${ext}`)
      : path.join(localSavesDir, `*${ext}`)
  );

  console.log(`📂 Watching: ${localSavesDir}`);
  console.log(`🎯 Extensions: ${saveExtensions.join(", ")}`);
  console.log(`📁 Recursive (per-character): ${recursive}\n`);

  const pending = new Map<string, ReturnType<typeof setTimeout>>();

  const handleChange = (filePath: string, event: string) => {
    if (pending.has(filePath)) clearTimeout(pending.get(filePath)!);

    const timer = setTimeout(async () => {
      pending.delete(filePath);

      // Derive character subfolder name for OpenMW
      let characterFolder: string | undefined;
      if (recursive) {
        const rel = path.relative(localSavesDir, filePath);
        const parts = rel.split(path.sep);
        // parts = ["abobus", "Quicksave.omwsave"]
        if (parts.length >= 2) characterFolder = parts[0];
      }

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