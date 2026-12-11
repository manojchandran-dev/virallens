#!/usr/bin/env node
/**
 * Sets the API's environment variables on an existing Render service and triggers a deploy.
 * Values are read from your LOCAL, git-ignored files and sent straight to Render; they are never printed or stored.
 *
 *   RENDER_API_KEY=rnd_xxx node scripts/render-set-env.mjs --service srv-xxxx --web-origin https://your-app.vercel.app
 *   node scripts/render-set-env.mjs --dry-run            # shows which keys would be sent (names + lengths only)
 *
 * Sources:  DATABASE_URL, GEMINI_API_KEY  <- apps/api/.env      (restricted app_user connection)
 *           MIGRATE_DATABASE_URL          <- .env.local DATABASE_URL_UNPOOLED (owner, direct connection)
 * Create the API key in Render: Account Settings > API Keys. Set it only in your own shell.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(`--${name}`);

function readEnv(file) {
  const p = resolve(root, file);
  if (!existsSync(p)) throw new Error(`Missing ${file}`);
  const out = {};
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trimStart().startsWith("#")) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

const api = readEnv("apps/api/.env");
const local = readEnv(".env.local");
const serviceId = arg("service", "srv-dcdrhe29lscs73fu33q0");
const webOrigin = arg("web-origin", "https://example.com");

const vars = {
  NODE_ENV: "production",
  STORAGE_LOCAL_DIR: "/data/storage",
  MAX_UPLOAD_MB: "50",
  AI_PROVIDER: api.AI_PROVIDER === "live" ? "live" : "gemini",
  WEB_ORIGIN: webOrigin,
  DATABASE_URL: api.DATABASE_URL,
  MIGRATE_DATABASE_URL: local.DATABASE_URL_UNPOOLED,
  GEMINI_API_KEY: api.GEMINI_API_KEY,
};
if (vars.AI_PROVIDER === "live") { vars.ANTHROPIC_API_KEY = api.ANTHROPIC_API_KEY; vars.VOYAGE_API_KEY = api.VOYAGE_API_KEY; }

const missing = Object.entries(vars).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) { console.error(`Missing values for: ${missing.join(", ")}`); process.exit(1); }

// Safety checks that catch the classic mix-ups without revealing anything.
const user = (u) => { try { return decodeURIComponent(new URL(u).username); } catch { return ""; } };
if (user(vars.DATABASE_URL) !== "app_user") { console.error("DATABASE_URL must be the restricted app_user connection (its user is not app_user)."); process.exit(1); }
if (user(vars.MIGRATE_DATABASE_URL) === "app_user") { console.error("MIGRATE_DATABASE_URL must be the OWNER connection, not app_user."); process.exit(1); }
if (/-pooler\./.test(vars.MIGRATE_DATABASE_URL)) { console.error("MIGRATE_DATABASE_URL should be the direct (unpooled) connection."); process.exit(1); }

if (flag("dry-run")) {
  for (const [k, v] of Object.entries(vars)) console.log(`${k.padEnd(22)} ${["NODE_ENV", "STORAGE_LOCAL_DIR", "MAX_UPLOAD_MB", "AI_PROVIDER", "WEB_ORIGIN"].includes(k) ? v : `<secret, ${v.length} chars>`}`);
  console.log(`\nDry run only. Service: ${serviceId}. Nothing was sent.`);
  process.exit(0);
}

const key = process.env.RENDER_API_KEY;
if (!key) { console.error("Set RENDER_API_KEY in your shell first (Render > Account Settings > API Keys)."); process.exit(1); }
const call = async (method, path, body) => {
  const r = await fetch(`https://api.render.com/v1${path}`, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${(await r.text()).slice(0, 200).replace(/postgres(ql)?:\/\/\S+/g, "<url>")}`);
  return r.status === 204 ? null : r.json().catch(() => null);
};

for (const [k, v] of Object.entries(vars)) { await call("PUT", `/services/${serviceId}/env-vars/${encodeURIComponent(k)}`, { value: v }); console.log(`set ${k}`); }
const d = await call("POST", `/services/${serviceId}/deploys`, { clearCache: "do_not_clear" });
console.log(`Deploy triggered${d?.id ? ` (${d.id})` : ""}. Watch it in the Render dashboard.`);
console.log("Reminder: attach a persistent disk at /data/storage in the dashboard (Disks) or uploaded PDFs are lost on redeploy.");
