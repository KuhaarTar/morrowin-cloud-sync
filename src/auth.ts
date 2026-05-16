import { google } from "googleapis";
import { OAuth2Client } from "google-auth-library";
import fs from "fs";
import path from "path";
import http from "http";
import { URL } from "url";
import open from "open";

const SCOPES = ["https://www.googleapis.com/auth/drive.file"];
const TOKEN_PATH = path.join(process.cwd(), "token.json");
const CREDENTIALS_PATH = path.join(process.cwd(), "credentials.json");

function loadCredentials() {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    throw new Error(
      `credentials.json not found.\n` +
        `Please follow the setup instructions in README.md to create a Google OAuth app\n` +
        `and download credentials.json into this folder.`
    );
  }
  const raw = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, "utf-8"));
  const { client_id, client_secret, redirect_uris } =
    raw.installed || raw.web;
  return { client_id, client_secret, redirect_uri: redirect_uris[0] };
}

async function getNewToken(oAuth2Client: OAuth2Client): Promise<void> {
  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
  });

  console.log("\n🔑 Opening browser for Google authorization...");
  await open(authUrl);

  // Local redirect server to capture the auth code automatically
  const code = await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url!, "http://localhost:3000");
      const code = url.searchParams.get("code");
      if (code) {
        res.end("<h2>Authorized! You can close this tab.</h2>");
        server.close();
        resolve(code);
      } else {
        res.end("<h2>No code received.</h2>");
        reject(new Error("No auth code received"));
      }
    });
    server.listen(3000, () =>
      console.log("Waiting for Google auth callback on http://localhost:3000 ...")
    );
    setTimeout(() => {
      server.close();
      reject(new Error("Auth timeout (60s)"));
    }, 60_000);
  });

  const { tokens } = await oAuth2Client.getToken(code);
  oAuth2Client.setCredentials(tokens);
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
  console.log("Token saved to token.json\n");
}

export async function getAuthClient(): Promise<OAuth2Client> {
  const { client_id, client_secret, redirect_uri } = loadCredentials();
  const oAuth2Client = new google.auth.OAuth2(
    client_id,
    client_secret,
    redirect_uri
  );

  if (fs.existsSync(TOKEN_PATH)) {
    const token = JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8"));
    oAuth2Client.setCredentials(token);
    // Auto-refresh if expired
    oAuth2Client.on("tokens", (newTokens) => {
      const merged = { ...token, ...newTokens };
      fs.writeFileSync(TOKEN_PATH, JSON.stringify(merged, null, 2));
    });
  } else {
    await getNewToken(oAuth2Client);
  }

  return oAuth2Client;
}
