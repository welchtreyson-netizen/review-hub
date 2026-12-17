import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { initialize, dispatch } from "./domain.js";

import { summarize } from "./digest.js";
const port = Number(process.env.PORT || 4211);
const volatile = process.env.VOLATILE === "1";
if (!volatile) mkdirSync(".data", { recursive: true });
const db = new DatabaseSync(volatile ? ":memory:" : ".data/local.sqlite");
db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000;");
db.exec("BEGIN IMMEDIATE");
try {
  initialize(db);
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
const interval = Number(process.env.SYNC_MINUTES || 0);
if (!Number.isInteger(interval) || interval < 0 || interval > 1440)
  throw Error("SYNC_MINUTES must be 0–1440.");
if (interval)
  setInterval(() => {
    try {
      db.exec("BEGIN IMMEDIATE");
      dispatch(db, { action: "sync" });
      db.exec("COMMIT");
    } catch {
      if (db.isTransaction) db.exec("ROLLBACK");
      console.warn("Scheduled refresh failed.");
    }
  }, interval * 60000).unref();

const assets = {
  "/": ["web/index.html", "text/html"],
  "/app.js": ["web/app.js", "text/javascript"],
  "/ui.js": ["web/ui.js", "text/javascript"],
  "/style.css": ["web/style.css", "text/css"],
  "/base.css": ["web/base.css", "text/css"],
  "/sans.woff2": [
    "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
    "font/woff2",
  ],
};

createServer(async (req, res) => {
  const send = (status, body, mime = "application/json") => {
    res.writeHead(status, {
      "Content-Type": mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control":
        mime.startsWith("font/") || mime === "image/svg+xml"
          ? "private,max-age=86400"
          : "no-store",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
    });
    res.end(mime === "application/json" ? JSON.stringify(body) : body);
  };
  const host = req.headers.host;
  if (
    !["127.0.0.1:" + port, "localhost:" + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== "http://" + host)
  )
    return send(403, { error: "Local requests only." });
  const path = req.url;
  if (req.method === "GET") {
    let asset = Object.hasOwn(assets, path) ? assets[path] : null;
    if (/^\/icons\/[a-z0-9-]+\.svg$/.test(path)) {
      const weight = path.endsWith("-fill.svg") ? "fill" : "regular";
      asset = [
        "node_modules/@phosphor-icons/core/assets/" +
          weight +
          "/" +
          path.slice(7),
        "image/svg+xml",
      ];
    }
    if (asset) {
      try {
        return send(200, readFileSync(asset[0]), asset[1]);
      } catch {
        return send(404, { error: "Missing asset." });
      }
    }
  }
  if (req.method !== "POST" || path !== "/api")
    return send(404, { error: "Unknown path." });
  if (req.headers["content-type"] !== "application/json")
    return send(415, { error: "JSON required." });
  let data;
  try {
    let size = 0;
    const parts = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 128 * 1024)
        return send(413, { error: "Request exceeds 128 KiB." });
      parts.push(chunk);
    }
    data = JSON.parse(Buffer.concat(parts));
    if (!data || typeof data.action !== "string") throw Error();
  } catch {
    return send(400, { error: "Invalid request." });
  }
  try {
    if (data.action === "summarize") {
      if (
        !Array.isArray(data.keys) ||
        data.keys.length > 8 ||
        !data.keys.every(Number.isSafeInteger)
      )
        throw new RangeError("Select up to eight reviews.");
      const select = db.prepare("SELECT rating,text FROM reviews WHERE key=?");
      const rows = data.keys.map((k) => select.get(k)).filter(Boolean);
      return send(200, {
        text: await summarize(rows, process.env.LOCAL_MODEL),
      });
    }
    db.exec("BEGIN IMMEDIATE");
    const result = dispatch(db, data);
    db.exec("COMMIT");
    send(200, { ...result, ai: Boolean(process.env.LOCAL_MODEL), interval });
  } catch (e) {
    if (db.isTransaction) db.exec("ROLLBACK");
    if (e instanceof RangeError) return send(400, { error: e.message });
    send(500, { error: "Could not complete that action." });
  }
}).listen(port, "127.0.0.1", () =>
  console.log("Open http://127.0.0.1:" + port),
);
