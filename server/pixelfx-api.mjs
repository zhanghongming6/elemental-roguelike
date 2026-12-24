import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 3855);
const DATA_DIR = process.env.DATA_DIR || "/srv/pixelfx-data";
const USERS_DIR = path.join(DATA_DIR, "users");
const INDEX_FILE = path.join(DATA_DIR, "index.json");
const LB_DIR = path.join(DATA_DIR, "leaderboards");

fs.mkdirSync(USERS_DIR, { recursive: true });
fs.mkdirSync(LB_DIR, { recursive: true });

// ---- Atomic JSON helpers ----
function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), "utf8");
  fs.renameSync(tmp, file);
}

// Index maps: syncCode -> uid, token -> uid, username(lower) -> uid
let index = readJson(INDEX_FILE, { codes: {}, tokens: {}, usernames: {} });
function saveIndex() {
  writeJsonAtomic(INDEX_FILE, index);
}

function genSyncCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = "";
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
    if (!index.codes[code]) return code;
  }
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hashHex] = stored.split(":");
  const derived = crypto.scryptSync(password, salt, 32);
  const target = Buffer.from(hashHex, "hex");
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function userFile(uid) {
  const safe = String(uid).replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(USERS_DIR, `${safe}.json`);
}

function loadUser(uid) {
  if (!uid) return null;
  return readJson(userFile(uid), null);
}

function saveUser(u) {
  u.updatedAt = Date.now();
  writeJsonAtomic(userFile(u.uid), u);
}

function todayBeijing() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function getAuthUser(req, urlObj) {
  const token = (req.headers["x-token"] || urlObj.searchParams.get("token") || "").toString().trim();
  if (!token) return null;
  const uid = index.tokens[token];
  return loadUser(uid);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, X-Token",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  res.end(body);
}

function readBody(req, maxBytes = 160 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function publicProfile(u) {
  return {
    token: u.token,
    syncCode: u.syncCode,
    username: u.username || null,
    save: u.save || null,
    checkpoint: u.checkpoint || null,
    updatedAt: u.updatedAt || Date.now(),
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, X-Token",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url || "/", "http://127.0.0.1");
  const route = urlObj.pathname.replace(/^\/pixelfx\/api/, "") || "/";

  try {
    if (req.method === "GET" && route === "/health") {
      return sendJson(res, 200, { ok: true, time: Date.now(), date: todayBeijing() });
    }

    if (req.method === "POST" && route === "/guest") {
      const body = await readBody(req);
      const uid = `u_${crypto.randomBytes(10).toString("hex")}`;
      const token = crypto.randomBytes(24).toString("hex");
      const syncCode = genSyncCode();
      const u = {
        uid,
        token,
        syncCode,
        username: null,
        passHash: null,
        save: body.save && typeof body.save === "object" ? body.save : null,
        checkpoint: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      saveUser(u);
      index.codes[syncCode] = uid;
      index.tokens[token] = uid;
      saveIndex();
      return sendJson(res, 200, { ok: true, ...publicProfile(u) });
    }

    if (req.method === "POST" && route === "/register") {
      const body = await readBody(req);
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      if (username.length < 2 || username.length > 20) {
        return sendJson(res, 400, { ok: false, error: "用户名长度需在 2~20 位之间" });
      }
      if (password.length < 4 || password.length > 48) {
        return sendJson(res, 400, { ok: false, error: "密码长度需在 4~48 位之间" });
      }
      const key = username.toLowerCase();
      if (index.usernames[key]) {
        return sendJson(res, 409, { ok: false, error: "该用户名已被占用，请换一个或直接登录" });
      }

      let u = getAuthUser(req, urlObj);
      if (u && !u.username) {
        u.username = username;
        u.passHash = hashPassword(password);
        if (body.save && typeof body.save === "object") u.save = body.save;
        saveUser(u);
        index.usernames[key] = u.uid;
        saveIndex();
        return sendJson(res, 200, { ok: true, ...publicProfile(u) });
      }

      const uid = `u_${crypto.randomBytes(10).toString("hex")}`;
      const token = crypto.randomBytes(24).toString("hex");
      const syncCode = genSyncCode();
      u = {
        uid,
        token,
        syncCode,
        username,
        passHash: hashPassword(password),
        save: body.save && typeof body.save === "object" ? body.save : null,
        checkpoint: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      saveUser(u);
      index.codes[syncCode] = uid;
      index.tokens[token] = uid;
      index.usernames[key] = uid;
      saveIndex();
      return sendJson(res, 200, { ok: true, ...publicProfile(u) });
    }

    if (req.method === "POST" && route === "/login") {
      const body = await readBody(req);
      const username = String(body.username || "").trim();
      const password = String(body.password || "");
      const uid = index.usernames[username.toLowerCase()];
      const u = loadUser(uid);
      if (!u || !verifyPassword(password, u.passHash)) {
        return sendJson(res, 401, { ok: false, error: "用户名或密码错误" });
      }
      return sendJson(res, 200, { ok: true, ...publicProfile(u) });
    }

    if (req.method === "POST" && route === "/sync-code") {
      const body = await readBody(req);
      const code = String(body.syncCode || "").trim().toUpperCase();
      const uid = index.codes[code];
      const u = loadUser(uid);
      if (!u) {
        return sendJson(res, 404, { ok: false, error: "未找到该 6 位云同步码，请检查输入" });
      }
      return sendJson(res, 200, { ok: true, ...publicProfile(u) });
    }

    if (req.method === "GET" && route === "/save") {
      const u = getAuthUser(req, urlObj);
      if (!u) return sendJson(res, 401, { ok: false, error: "未登录或凭证失效" });
      return sendJson(res, 200, { ok: true, ...publicProfile(u) });
    }

    if (req.method === "POST" && route === "/save") {
      const u = getAuthUser(req, urlObj);
      if (!u) return sendJson(res, 401, { ok: false, error: "未登录或凭证失效" });
      const body = await readBody(req);
      if (body.save && typeof body.save === "object") u.save = body.save;
      if ("checkpoint" in body) u.checkpoint = body.checkpoint || null;
      saveUser(u);
      return sendJson(res, 200, { ok: true, updatedAt: u.updatedAt });
    }

    if (req.method === "GET" && route === "/leaderboard") {
      const date = (urlObj.searchParams.get("date") || todayBeijing()).replace(/[^0-9-]/g, "").slice(0, 10);
      const file = path.join(LB_DIR, `${date}.json`);
      const rows = readJson(file, []);
      return sendJson(res, 200, { ok: true, date, entries: rows.slice(0, 30) });
    }

    if (req.method === "POST" && route === "/leaderboard") {
      const u = getAuthUser(req, urlObj);
      const body = await readBody(req);
      const date = String(body.date || todayBeijing()).replace(/[^0-9-]/g, "").slice(0, 10);
      const file = path.join(LB_DIR, `${date}.json`);
      const rows = readJson(file, []);
      const uid = u ? u.uid : `anon_${crypto.randomBytes(4).toString("hex")}`;
      const name = String(body.name || u?.username || (u ? `法师#${u.syncCode.slice(-4)}` : "无名法师")).slice(0, 18);
      const entry = {
        uid,
        name,
        heroId: String(body.heroId || "pyro").slice(0, 16),
        score: Math.max(0, Math.min(9999999, Math.round(Number(body.score || 0)))),
        timeSec: Math.max(0, Math.round(Number(body.timeSec || 0))),
        kills: Math.max(0, Math.round(Number(body.kills || 0))),
        bosses: Math.max(0, Math.round(Number(body.bosses || 0))),
        updatedAt: Date.now(),
      };
      const existingIdx = rows.findIndex((r) => r.uid === uid);
      if (existingIdx >= 0) {
        if (entry.score >= rows[existingIdx].score) rows[existingIdx] = entry;
      } else {
        rows.push(entry);
      }
      rows.sort((a, b) => b.score - a.score || b.timeSec - a.timeSec);
      const trimmed = rows.slice(0, 50);
      writeJsonAtomic(file, trimmed);
      return sendJson(res, 200, { ok: true, date, entries: trimmed.slice(0, 30) });
    }

    return sendJson(res, 404, { ok: false, error: "Not Found" });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || "SERVER_ERROR" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[pixelfx-api] listening on http://127.0.0.1:${PORT}, data=${DATA_DIR}`);
});
