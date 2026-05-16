# Refactor: structural split of morrowin-cloud-sync

## Context

[src/sync.ts](../src/sync.ts) has accreted three responsibilities (Drive helpers, upload pipeline, download pipeline) plus open-coded branching on `config.recursive` that's also duplicated in [src/watcher.ts](../src/watcher.ts). The `GameMode` type is declared twice ([src/config.ts:4](../src/config.ts#L4) and [src/types/index.ts:1](../src/types/index.ts#L1)), and `downloadSaves` reinvents folder resolution that `getTargetFolderId` already provides. In watch mode, `uploadFile` re-auths and re-resolves the full Drive folder tree on every save event, which is wasteful and rate-limit-prone.

This refactor splits `sync.ts` into focused modules, introduces a `SaveLayout` strategy to collapse the openmw/morrowind branching into one code path, deduplicates the `GameMode` type, caches the Drive client + resolved folder IDs, and hardens Drive `q=` query construction against quote characters in names.

**Behavior contract:** the CLI surface, log output (emoji + wording), Drive folder layout, and on-disk paths must not change. The only observable difference allowed is that watch-mode uploads after the first one will be faster (cached folder ID), and Drive queries will no longer break if a future save filename contains a `'`.

## Target structure

```
src/
  index.ts                  — CLI entry (unchanged surface)
  config.ts                 — game configs (GAME_MODE constant stays hardcoded)
  auth.ts                   — unchanged
  types/
    index.ts                — single GameMode + GameConfig + new SaveGroup type
  drive/
    client.ts               — cached getDrive()
    query.ts                — escapeDriveQuery() for 'q=' strings
    folders.ts              — getOrCreateDriveFolder, getTargetFolderId, listDriveSubfolders, cached gameFolderId resolver
    files.ts                — listDriveFiles, uploadFile, downloadFile
  layout/
    index.ts                — SaveLayout interface + getLayout(config) factory
    flat.ts                 — FlatLayout (vanilla Morrowind)
    perCharacter.ts         — PerCharacterLayout (OpenMW)
  commands/
    upload.ts               — uploadSaves() (layout-driven)
    download.ts             — downloadSaves() (layout-driven)
    watch.ts                — watchSaves() (layout-driven)
```

## Key abstractions

### `SaveLayout` ([src/layout/index.ts](../src/layout/index.ts))

Collapses the `if (config.recursive)` branches. Both modes implement the same shape:

```ts
export interface SaveGroup {
  character?: string;        // undefined = flat layout root
  localDir: string;          // directory holding the files for this group
  files: string[];           // matching save filenames (basename only)
}

export interface SaveLayout {
  /** Scan localSavesDir and return one group per upload unit. */
  listLocalGroups(): SaveGroup[];

  /** Chokidar glob(s) for watch mode. */
  watchPatterns(): string[];

  /** Given a path emitted by chokidar, derive the character folder (if any). */
  characterFromWatchPath(filePath: string): string | undefined;

  /** Resolve the per-group Drive folder under `gameId`. */
  listDriveGroups(
    drive: drive_v3.Drive,
    gameId: string
  ): Promise<Array<{ character?: string; folderId: string }>>;
}
```

- `FlatLayout` returns at most one group with `character: undefined`; `listDriveGroups` returns `[{ folderId: gameId }]`.
- `PerCharacterLayout` iterates `readdirSync(localSavesDir, { withFileTypes: true })` for local groups, and uses `listDriveSubfolders` for Drive groups.

`uploadSaves`, `downloadSaves`, and `watchSaves` then each contain a single loop over groups — no `if (recursive)` anywhere outside the layout module.

### Drive client cache ([src/drive/client.ts](../src/drive/client.ts))

```ts
let cached: drive_v3.Drive | null = null;
export async function getDrive(): Promise<drive_v3.Drive> {
  if (cached) return cached;
  const auth = await getAuthClient();
  cached = google.drive({ version: "v3", auth });
  return cached;
}
```

Process-scoped, no invalidation needed — `getAuthClient` already wires the `tokens` event for refresh in [src/auth.ts:77-80](../src/auth.ts#L77-L80).

### Folder-ID cache ([src/drive/folders.ts](../src/drive/folders.ts))

`getTargetFolderId` already exists ([src/sync.ts:46](../src/sync.ts#L46)). Add a per-process memoization keyed by `characterFolder ?? "__root__"` so watch-mode uploads don't re-list the Drive tree on each save. Same function, cached results.

### Drive query escaping ([src/drive/query.ts](../src/drive/query.ts))

```ts
export const escapeDriveQuery = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
```

Apply at every `name='${...}'` site in [src/sync.ts:22](../src/sync.ts#L22). Save filenames in practice never contain `'`, so this is defensive — no behavior change for current inputs.

## File-by-file migration

### [src/types/index.ts](../src/types/index.ts)
- Keep `GameMode` and `GameConfig` here as the single source.
- Add `SaveGroup` (see above).

### [src/config.ts](../src/config.ts)
- Remove the local `export type GameMode = ...` ([src/config.ts:4](../src/config.ts#L4)); import from `./types`.
- Re-export `GAME_MODE` unchanged to preserve any external references (there are none in-tree, but it's a public-looking constant).
- Everything else unchanged.

### [src/drive/client.ts](../src/drive/client.ts) (new)
- Move `getDrive` from [src/sync.ts:9-12](../src/sync.ts#L9-L12), add memoization.

### [src/drive/query.ts](../src/drive/query.ts) (new)
- Just the `escapeDriveQuery` helper.

### [src/drive/folders.ts](../src/drive/folders.ts) (new)
- Move `getOrCreateDriveFolder` ([src/sync.ts:15](../src/sync.ts#L15)), `getTargetFolderId` ([src/sync.ts:46](../src/sync.ts#L46)), `listDriveSubfolders` ([src/sync.ts:83](../src/sync.ts#L83)).
- Apply `escapeDriveQuery` to interpolated `name` and `parentId` values.
- Add `Map<string,string>` cache for `getTargetFolderId` results.

### [src/drive/files.ts](../src/drive/files.ts) (new)
- Move `listDriveFiles` ([src/sync.ts:59](../src/sync.ts#L59)), `uploadFile` ([src/sync.ts:105](../src/sync.ts#L105)), `downloadFile` ([src/sync.ts:231](../src/sync.ts#L231)).
- `uploadFile` keeps the same signature `(filePath, characterFolder?)` and the same log lines (`🔄 Updated:`, `⬆️  Uploaded:`).

### [src/layout/index.ts](../src/layout/index.ts) (new)
- `SaveLayout` interface and `getLayout(config: GameConfig): SaveLayout` factory dispatching on `config.recursive`.

### [src/layout/flat.ts](../src/layout/flat.ts) (new)
- Implements the vanilla path currently at [src/sync.ts:166-182](../src/sync.ts#L166-L182) and [src/sync.ts:213-228](../src/sync.ts#L213-L228).
- `watchPatterns()` returns `saveExtensions.map(ext => path.join(localSavesDir, '*' + ext))`.
- `characterFromWatchPath()` returns `undefined`.

### [src/layout/perCharacter.ts](../src/layout/perCharacter.ts) (new)
- Implements the OpenMW path currently at [src/sync.ts:140-164](../src/sync.ts#L140-L164) and [src/sync.ts:194-212](../src/sync.ts#L194-L212).
- `watchPatterns()` returns `path.join(localSavesDir, '**', '*' + ext)`.
- `characterFromWatchPath()` mirrors [src/watcher.ts:30-36](../src/watcher.ts#L30-L36).

### [src/commands/upload.ts](../src/commands/upload.ts) (new)
- Replaces `uploadSaves` from [src/sync.ts:135](../src/sync.ts#L135). One loop over `layout.listLocalGroups()`, calling `uploadFile(path.join(group.localDir, file), group.character)`.
- Preserves existing log lines exactly: `⚠️  No character folders found.`, `\n👤 Character: ${c} (${n} save(s))`, `⚠️  No save files found locally.`, `Found ${n} save file(s).`.

### [src/commands/download.ts](../src/commands/download.ts) (new)
- Replaces `downloadSaves` from [src/sync.ts:188](../src/sync.ts#L188). Uses `getTargetFolderId(drive)` (no character) instead of re-resolving root+game folders inline. Then loops over `layout.listDriveGroups(drive, gameId)`.
- Preserves the same log lines: `⚠️  No character folders found on Drive.`, `\n👤 Character: ${c} (${n} save(s))`, `⚠️  No save files found on Google Drive.`, `Found ${n} save file(s) on Drive.`.

### [src/commands/watch.ts](../src/commands/watch.ts) (new)
- Replaces `watchSaves` from [src/watcher.ts](../src/watcher.ts). Uses `layout.watchPatterns()` and `layout.characterFromWatchPath()`.
- Keeps the same intro logs and per-event log format.

### [src/index.ts](../src/index.ts)
- Update imports: `./commands/upload`, `./commands/download`, `./commands/watch`. Everything else unchanged.

### [src/sync.ts](../src/sync.ts), [src/watcher.ts](../src/watcher.ts)
- Delete after migration.

## What is explicitly NOT changing

- `GAME_MODE` stays a hardcoded constant in `config.ts` — no env/CLI flag (that would be a behavior change).
- No new dependencies, no test harness.
- No change to `auth.ts`, `credentials.json`, `token.json` handling, OAuth port, or scopes.
- Log strings, including emojis and trailing punctuation, are preserved byte-for-byte.
- Drive folder layout on the remote side is identical.

## Verification

1. `npx tsc --noEmit` — passes with zero errors.
2. Manual smoke against current `GAME_MODE = "openmw"` config:
   - `npm start upload` — output matches pre-refactor: `⬆️  Uploading saves to Google Drive...`, then `👤 Character: ...` blocks, then `✅ Upload complete.`
   - `npm start download` to an empty temp `localSavesDir` (point `config.localSavesDir` at a scratch dir) — every character folder + file is restored, log lines match.
   - `npm start watch` — touch a `.omwsave` under a character subfolder, confirm one `💾 Save updated: <char>/<file>` line after `watchDebounceMs`, then `🔄 Updated: <char>/<file>`. Touch a second file and confirm no extra `listFiles` round-trips happen for the same folder (manual: add a one-shot `console.log` inside the cached `getTargetFolderId` during local testing, then remove).
3. Temporarily flip `GAME_MODE = "morrowind"` (don't commit) and repeat upload/download/watch against a scratch dir with a couple of `.ess` files — confirm flat-layout log lines match pre-refactor.
4. Diff Drive folder contents before and after (Google Drive web UI): folder tree `MorrowindSaves/OpenMW/<char>/...` must be identical.

## Suggested commit sequence

1. Move `GameMode` to `types/`, update `config.ts` import.
2. Extract `drive/` modules (client, query, folders, files) — pure move, no logic change yet.
3. Add Drive-query escaping and `getDrive`/`getTargetFolderId` caching.
4. Introduce `layout/` modules.
5. Rewrite `commands/upload.ts`, `commands/download.ts`, `commands/watch.ts` against the layout interface; delete `sync.ts` and `watcher.ts`.
6. Update `index.ts` imports.

Each commit should leave `npx tsc --noEmit` green and the CLI runnable.
