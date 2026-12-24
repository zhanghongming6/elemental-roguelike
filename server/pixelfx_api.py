#!/usr/bin/env python3
"""
Elemental Roguelike (pixelfx) Cloud Save & Daily Leaderboard API
Zero external dependencies: Python 3.11 stdlib + SQLite WAL.
"""
import datetime
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("PORT", "3855"))
DATA_DIR = os.environ.get("DATA_DIR", "/srv/pixelfx-data")
DB_PATH = os.path.join(DATA_DIR, "pixelfx.db")
os.makedirs(DATA_DIR, exist_ok=True)

DB_LOCK = threading.Lock()
CONN = sqlite3.connect(DB_PATH, check_same_thread=False)
CONN.row_factory = sqlite3.Row
with DB_LOCK:
    CONN.execute("PRAGMA journal_mode=WAL;")
    CONN.execute("PRAGMA synchronous=NORMAL;")
    CONN.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            uid TEXT PRIMARY KEY,
            token TEXT UNIQUE NOT NULL,
            sync_code TEXT UNIQUE NOT NULL,
            username TEXT,
            username_lower TEXT UNIQUE,
            pass_hash TEXT,
            save_json TEXT,
            checkpoint_json TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        """
    )
    CONN.execute(
        """
        CREATE TABLE IF NOT EXISTS leaderboard (
            day TEXT NOT NULL,
            uid TEXT NOT NULL,
            name TEXT NOT NULL,
            hero_id TEXT NOT NULL,
            score INTEGER NOT NULL,
            time_sec INTEGER NOT NULL,
            kills INTEGER NOT NULL,
            bosses INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (day, uid)
        );
        """
    )
    CONN.commit()


def now_ms() -> int:
    return int(time.time() * 1000)


def today_beijing() -> str:
    tz = datetime.timezone(datetime.timedelta(hours=8))
    return datetime.datetime.now(tz).strftime("%Y-%m-%d")


def gen_sync_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(40):
        code = "".join(secrets.choice(alphabet) for _ in range(6))
        row = CONN.execute("SELECT 1 FROM users WHERE sync_code = ?", (code,)).fetchone()
        if not row:
            return code
    return secrets.token_hex(4).upper()


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1, dklen=32)
    return f"{salt}:{dk.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or ":" not in stored:
        return False
    salt, hex_hash = stored.split(":", 1)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1, dklen=32)
    return hmac.compare_digest(dk.hex(), hex_hash)


def parse_json_safe(raw: str | None):
    if not raw:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


def public_profile(row) -> dict:
    return {
        "token": row["token"],
        "syncCode": row["sync_code"],
        "username": row["username"],
        "save": parse_json_safe(row["save_json"]),
        "checkpoint": parse_json_safe(row["checkpoint_json"]),
        "updatedAt": row["updated_at"],
    }


class ApiHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass  # Keep journald quiet on normal requests

    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self, max_bytes: int = 180 * 1024) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        if length > max_bytes:
            raise ValueError("BODY_TOO_LARGE")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _get_auth_row(self, qs: dict):
        token = (self.headers.get("X-Token") or (qs.get("token") or [""])[0]).strip()
        if not token:
            return None
        with DB_LOCK:
            return CONN.execute("SELECT * FROM users WHERE token = ?", (token,)).fetchone()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Token")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        route = parsed.path
        if route.startswith("/pixelfx/api"):
            route = route[len("/pixelfx/api") :] or "/"
        qs = parse_qs(parsed.query)

        try:
            if route == "/health":
                return self._send_json(200, {"ok": True, "time": now_ms(), "date": today_beijing()})

            if route == "/save":
                row = self._get_auth_row(qs)
                if not row:
                    return self._send_json(401, {"ok": False, "error": "未登录或凭证失效"})
                return self._send_json(200, {"ok": True, **public_profile(row)})

            if route == "/leaderboard":
                day = ((qs.get("date") or [today_beijing()])[0] or today_beijing())[:10]
                with DB_LOCK:
                    rows = CONN.execute(
                        """
                        SELECT uid, name, hero_id, score, time_sec, kills, bosses, updated_at
                        FROM leaderboard WHERE day = ?
                        ORDER BY score DESC, time_sec DESC
                        LIMIT 30
                        """,
                        (day,),
                    ).fetchall()
                entries = [
                    {
                        "name": r["name"],
                        "heroId": r["hero_id"],
                        "score": r["score"],
                        "timeSec": r["time_sec"],
                        "kills": r["kills"],
                        "bosses": r["bosses"],
                        "updatedAt": r["updated_at"],
                    }
                    for r in rows
                ]
                return self._send_json(200, {"ok": True, "date": day, "entries": entries})

            return self._send_json(404, {"ok": False, "error": "Not Found"})
        except Exception as exc:
            return self._send_json(500, {"ok": False, "error": str(exc)})

    def do_POST(self):
        parsed = urlparse(self.path)
        route = parsed.path
        if route.startswith("/pixelfx/api"):
            route = route[len("/pixelfx/api") :] or "/"
        qs = parse_qs(parsed.query)

        try:
            body = self._read_json()

            if route == "/guest":
                uid = "u_" + secrets.token_hex(10)
                token = secrets.token_hex(24)
                ts = now_ms()
                save_str = json.dumps(body["save"], ensure_ascii=False) if isinstance(body.get("save"), dict) else None
                with DB_LOCK:
                    sync_code = gen_sync_code()
                    CONN.execute(
                        """
                        INSERT INTO users (uid, token, sync_code, save_json, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (uid, token, sync_code, save_str, ts, ts),
                    )
                    CONN.commit()
                    row = CONN.execute("SELECT * FROM users WHERE uid = ?", (uid,)).fetchone()
                return self._send_json(200, {"ok": True, **public_profile(row)})

            if route == "/register":
                username = str(body.get("username") or "").strip()
                password = str(body.get("password") or "")
                if not (2 <= len(username) <= 20):
                    return self._send_json(400, {"ok": False, "error": "用户名长度需在 2~20 位之间"})
                if not (4 <= len(password) <= 48):
                    return self._send_json(400, {"ok": False, "error": "密码长度需在 4~48 位之间"})
                uname_low = username.lower()
                pw_hash = hash_password(password)
                ts = now_ms()
                save_str = json.dumps(body["save"], ensure_ascii=False) if isinstance(body.get("save"), dict) else None

                existing_auth = self._get_auth_row(qs)
                with DB_LOCK:
                    dup = CONN.execute("SELECT uid FROM users WHERE username_lower = ?", (uname_low,)).fetchone()
                    if dup:
                        return self._send_json(409, {"ok": False, "error": "该用户名已被占用，请换一个或直接登录"})

                    if existing_auth and not existing_auth["username"]:
                        CONN.execute(
                            """
                            UPDATE users SET username = ?, username_lower = ?, pass_hash = ?,
                                save_json = COALESCE(?, save_json), updated_at = ?
                            WHERE uid = ?
                            """,
                            (username, uname_low, pw_hash, save_str, ts, existing_auth["uid"]),
                        )
                        CONN.commit()
                        row = CONN.execute("SELECT * FROM users WHERE uid = ?", (existing_auth["uid"],)).fetchone()
                        return self._send_json(200, {"ok": True, **public_profile(row)})

                    uid = "u_" + secrets.token_hex(10)
                    token = secrets.token_hex(24)
                    sync_code = gen_sync_code()
                    CONN.execute(
                        """
                        INSERT INTO users (uid, token, sync_code, username, username_lower, pass_hash, save_json, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (uid, token, sync_code, username, uname_low, pw_hash, save_str, ts, ts),
                    )
                    CONN.commit()
                    row = CONN.execute("SELECT * FROM users WHERE uid = ?", (uid,)).fetchone()
                return self._send_json(200, {"ok": True, **public_profile(row)})

            if route == "/login":
                username = str(body.get("username") or "").strip().lower()
                password = str(body.get("password") or "")
                with DB_LOCK:
                    row = CONN.execute("SELECT * FROM users WHERE username_lower = ?", (username,)).fetchone()
                if not row or not verify_password(password, row["pass_hash"]):
                    return self._send_json(401, {"ok": False, "error": "用户名或密码错误"})
                return self._send_json(200, {"ok": True, **public_profile(row)})

            if route == "/sync-code":
                code = str(body.get("syncCode") or "").strip().upper()
                with DB_LOCK:
                    row = CONN.execute("SELECT * FROM users WHERE sync_code = ?", (code,)).fetchone()
                if not row:
                    return self._send_json(404, {"ok": False, "error": "未找到该 6 位云同步码，请检查输入"})
                return self._send_json(200, {"ok": True, **public_profile(row)})

            if route == "/save":
                row = self._get_auth_row(qs)
                if not row:
                    return self._send_json(401, {"ok": False, "error": "未登录或凭证失效"})
                ts = now_ms()
                has_save = isinstance(body.get("save"), dict)
                has_cp = "checkpoint" in body
                save_str = json.dumps(body["save"], ensure_ascii=False) if has_save else row["save_json"]
                cp_str = (
                    (json.dumps(body["checkpoint"], ensure_ascii=False) if body["checkpoint"] is not None else None)
                    if has_cp
                    else row["checkpoint_json"]
                )
                with DB_LOCK:
                    CONN.execute(
                        "UPDATE users SET save_json = ?, checkpoint_json = ?, updated_at = ? WHERE uid = ?",
                        (save_str, cp_str, ts, row["uid"]),
                    )
                    CONN.commit()
                return self._send_json(200, {"ok": True, "updatedAt": ts})

            if route == "/leaderboard":
                row = self._get_auth_row(qs)
                day = str(body.get("date") or today_beijing())[:10]
                uid = row["uid"] if row else ("anon_" + secrets.token_hex(4))
                default_name = (row["username"] or f"法师#{row['sync_code'][-4:]}") if row else "无名法师"
                name = str(body.get("name") or default_name).strip()[:18] or default_name
                hero_id = str(body.get("heroId") or "pyro")[:16]
                score = max(0, min(9999999, int(round(float(body.get("score") or 0)))))
                time_sec = max(0, int(round(float(body.get("timeSec") or 0))))
                kills = max(0, int(round(float(body.get("kills") or 0))))
                bosses = max(0, int(round(float(body.get("bosses") or 0))))
                ts = now_ms()
                with DB_LOCK:
                    prev = CONN.execute("SELECT score FROM leaderboard WHERE day = ? AND uid = ?", (day, uid)).fetchone()
                    if not prev or score >= prev["score"]:
                        CONN.execute(
                            """
                            INSERT INTO leaderboard (day, uid, name, hero_id, score, time_sec, kills, bosses, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                            ON CONFLICT(day, uid) DO UPDATE SET
                                name=excluded.name, hero_id=excluded.hero_id, score=excluded.score,
                                time_sec=excluded.time_sec, kills=excluded.kills, bosses=excluded.bosses,
                                updated_at=excluded.updated_at
                            """,
                            (day, uid, name, hero_id, score, time_sec, kills, bosses, ts),
                        )
                        CONN.commit()
                    rows = CONN.execute(
                        """
                        SELECT name, hero_id, score, time_sec, kills, bosses, updated_at
                        FROM leaderboard WHERE day = ?
                        ORDER BY score DESC, time_sec DESC
                        LIMIT 30
                        """,
                        (day,),
                    ).fetchall()
                entries = [
                    {
                        "name": r["name"],
                        "heroId": r["hero_id"],
                        "score": r["score"],
                        "timeSec": r["time_sec"],
                        "kills": r["kills"],
                        "bosses": r["bosses"],
                        "updatedAt": r["updated_at"],
                    }
                    for r in rows
                ]
                return self._send_json(200, {"ok": True, "date": day, "entries": entries})

            return self._send_json(404, {"ok": False, "error": "Not Found"})
        except ValueError as ve:
            return self._send_json(400, {"ok": False, "error": str(ve)})
        except Exception as exc:
            return self._send_json(500, {"ok": False, "error": str(exc)})


if __name__ == "__main__":
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), ApiHandler)
    print(f"[pixelfx-api] listening on http://127.0.0.1:{PORT}, db={DB_PATH}", flush=True)
    httpd.serve_forever()
