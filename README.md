# ☁️ Morrowind Cloud Save — Google Drive Sync

Auto-sync your Morrowind saves to Google Drive. Supports manual upload/download and a file-watcher that uploads automatically whenever you save in-game.

Works with both **vanilla Morrowind** and **[OpenMW](https://openmw.org/)**.

---

## 🎯 Who is this for?

This project is for people who own Morrowind on **[GOG](https://www.gog.com/galaxy)**.

Unlike **Steam**, which provides built-in cloud sync for Morrowind, **GOG Galaxy does not support cloud saves for Morrowind**. If you play on multiple machines (desktop + laptop, home + work, etc.) or just want a safe backup of your saves, you have to do it manually — which is exactly the problem I hit. So I built this small CLI: point it at your saves folder once, run `watch`, and every in-game save lands in your own Google Drive automatically.

It uses **your own** Google OAuth app and the `drive.file` scope, meaning the script can only see files it creates — never the rest of your Drive.

---

## 🛠 Requirements

- [Node.js](https://nodejs.org/) v18 or later
- A Google account with Google Drive
- Morrowind (GOG) or OpenMW installed locally

---

## 🚀 Quick start

1. **Clone & install**
   ```bash
   git clone <this repo>
   cd morrowin-cloud-sync
   npm install
   ```
2. **Create your Google OAuth credentials** → see [Step 1](#-step-1--google-oauth-setup-one-time) below. Save the downloaded file as `credentials.json` in the project root.
3. **Point the tool at your saves folder** → see [Step 2](#-step-2--locate-your-saves-folder-and-update-the-config) below.
4. **First run — authorize once**
   ```bash
   npm start upload
   ```
   A browser tab opens asking you to grant access. After approval, a `token.json` is created and you won't be asked again.
   - ⚠️ If the redirect tab shows `This site can't be reached` and the URL looks like `http://localhost/?code=...` (no port), see [Troubleshooting](#-troubleshooting--oauth-redirect-missing-port).
5. **Start auto-syncing**
   ```bash
   npm start watch
   ```
   Leave this running while you play — every save is uploaded within a couple of seconds.

---

## 🔑 Step 1 — Google OAuth Setup (one-time)

You need to create a free OAuth app so this script can access **your own** Drive.

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (e.g. `MorrowindSync`)
3. Go to **APIs & Services → Library**, search for **Google Drive API**, and enable it
4. Go to **APIs & Services → OAuth consent screen**
   - Choose **External**, fill in app name (anything), save
   - Add your Gmail as a **Test user**
5. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**
   - Application type: **Desktop app**
   - Click Create, then **Download JSON**
6. Rename the downloaded file to `credentials.json` and place it in this project folder

---

## 📂 Step 2 — Locate your saves folder and update the config

Open [`src/config.ts`](src/config.ts) and set `localSavesDir` to the absolute path of your saves folder. Also pick the right `GAME_MODE` (`"morrowind"` for GOG/vanilla, `"openmw"` for OpenMW).

### Where saves live by default

| Game / Platform | Typical path |
|---|---|
| **Morrowind (GOG)** — Windows | `C:\Program Files (x86)\GOG Galaxy\Games\Morrowind\Saves` |
| **Morrowind (GOG)** — custom install | `<your install folder>\Morrowind\Saves` |
| **Morrowind (vanilla, older installers)** | `Documents\My Games\Morrowind\Saves` |
| **OpenMW** — Windows | `Documents\My Games\OpenMW\Saves\<character>\` |
| **OpenMW** — macOS | `~/Library/Application Support/openmw/saves/<character>/` |
| **OpenMW** — Linux | `~/.local/share/openmw/saves/<character>/` |

### How to find it if those don't match

- **GOG Galaxy**: right-click Morrowind → **Manage installation → Show folder**. The `Saves` directory is inside.
- **In game**: load a save, note the slot name, then search your drive for `*.ess` (Morrowind) or `*.omwsave` (OpenMW). The folder containing those files is `localSavesDir`.
- **OpenMW**: open OpenMW launcher → it shows the saves path on the main screen.

### Important: use double backslashes in the path

In `src/config.ts`, escape backslashes — `\\` instead of `\`:

```ts
localSavesDir: "C:\\Program Files (x86)\\GOG Galaxy\\Games\\Morrowind\\Saves",
```

The other settings you can tweak:

| Setting | Default (Morrowind) | Default (OpenMW) | Description |
|---|---|---|---|
| `localSavesDir` | `...\Morrowind\Saves` | `...\OpenMW\Saves` | Local save folder |
| `driveFolderName` | `MorrowindSaves` | `MorrowindSaves` | Root folder created on Drive |
| `driveSubfolder` | `Morrowind` | `OpenMW` | Subfolder under the root |
| `saveExtensions` | `.ess`, `.bak` | `.omwsave` | File types to sync |
| `recursive` | `false` | `true` | OpenMW stores saves per-character in subfolders, vanilla doesn't |
| `watchDebounceMs` | `2000` | `2000` | Delay before upload fires after a file change (ms) |

---

## ▶️ Usage

### Upload all local saves → Drive
```bash
npm start upload
```

### Download all saves from Drive → local
```bash
npm start download
```

Use this when setting up a second machine: install the project, copy your `credentials.json` (and optionally `token.json`) over, point `localSavesDir` at where you want the saves to land, and run `download`.

### Watch mode — auto-upload when you save in-game
```bash
npm start watch
```

Leave it running in a terminal while you play. Each in-game save is debounced by `watchDebounceMs` (default 2s) and then uploaded.

> On first run, a browser window opens asking you to authorize with Google. After that, a `token.json` is saved and you won't need to authorize again.

---

## 🐛 Troubleshooting — OAuth redirect missing port

On first authorization, Google redirects your browser back to the tiny local server this tool spins up on **port 3000** (so the URL should look like `http://localhost:3000/?code=...`).

There's a known quirk where the redirect URL Google sends you to **drops the `:3000` port**, leaving you on `http://localhost/?code=...`, and the browser shows `This site can't be reached`. The auth code is still in the URL, the local server is still listening on port 3000 — the browser just didn't include the port.

**Fix:** in the address bar, manually add `:3000` after `localhost`, keeping the rest of the URL intact, then press Enter:

```
Before:  http://localhost/?code=4/0AX4...&scope=https://www.googleapis.com/auth/drive.file
After:   http://localhost:3000/?code=4/0AX4...&scope=https://www.googleapis.com/auth/drive.file
```

The page will then show `Authorized! You can close this tab.` and `token.json` will be written. You only have to do this once.

---

## 🔒 Security notes

- `credentials.json` and `token.json` are **your private keys** — never share or commit them
- The script only requests the `drive.file` scope, meaning it can **only see files it creates** — not your entire Drive

---

## 💡 Tip — Run watch mode on game launch

Create a `watch.bat` file in the project folder:

```bat
@echo off
cd /d "%~dp0"
npm start watch
pause
```

Run it before launching Morrowind and your saves will sync automatically.
