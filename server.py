#!/usr/bin/env python3
"""
Kule Tango - Sıfır Bağımlılıklı Okul Laboratuvarı Çok Oyunculu Sunucusu
Python 3 standart kütüphanesi ile çalışır (harici paket gerekmez).
SQLite kalıcı veritabanı + Server-Sent Events (SSE) ile gerçek zamanlı senkronizasyon.

Kullanım:
  python3 server.py [port]
Varsayılan port: 8080
"""

import json
import mimetypes
import os
import queue
import socket
import sqlite3
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "tower_tango.db")
DEFAULT_PORT = 8080

# Mimetyples garantisi (ES Modules için .js mutlaka application/javascript olmalı)
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


def now_ms() -> int:
    return int(time.time() * 1000)


def get_lan_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127."):
            ips.append(ip)
    except Exception:
        pass
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    return ips


class RoomStore:
    def __init__(self, db_path: str):
        self.db_path = db_path
        self.lock = threading.RLock()
        self.subscribers = {}  # room_code -> set of Queue
        self._init_db()

    def _conn(self):
        conn = sqlite3.connect(self.db_path, timeout=10, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self.lock:
            conn = self._conn()
            cur = conn.cursor()
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS rooms (
                    code TEXT PRIMARY KEY,
                    status TEXT NOT NULL DEFAULT 'lobby',
                    duration_sec INTEGER NOT NULL DEFAULT 600,
                    started_at INTEGER,
                    remaining_sec REAL NOT NULL DEFAULT 600,
                    topics_json TEXT NOT NULL DEFAULT '["math","relational","logical","precedence"]',
                    reset_version INTEGER NOT NULL DEFAULT 1,
                    updated_at INTEGER NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS players (
                    room_code TEXT NOT NULL,
                    player_id TEXT NOT NULL,
                    data_json TEXT NOT NULL,
                    updated_at INTEGER NOT NULL,
                    PRIMARY KEY (room_code, player_id)
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS events (
                    id TEXT PRIMARY KEY,
                    room_code TEXT NOT NULL,
                    data_json TEXT NOT NULL,
                    ts INTEGER NOT NULL
                )
                """
            )
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_events_room_ts ON events(room_code, ts DESC)"
            )
            conn.commit()
            conn.close()

    def subscribe(self, room_code: str):
        q = queue.Queue(maxsize=30)
        with self.lock:
            self.subscribers.setdefault(room_code, set()).add(q)
        return q

    def unsubscribe(self, room_code: str, q):
        with self.lock:
            subs = self.subscribers.get(room_code)
            if subs and q in subs:
                subs.remove(q)

    def _broadcast(self, room_code: str):
        state = self.get_room(room_code)
        if state is None:
            return
        payload = json.dumps(state, ensure_ascii=False)
        with self.lock:
            subs = list(self.subscribers.get(room_code, []))
        for q in subs:
            try:
                if q.full():
                    try:
                        q.get_nowait()
                    except queue.Empty:
                        pass
                q.put_nowait(payload)
            except Exception:
                pass

    def get_latest_room_code(self):
        with self.lock:
            conn = self._conn()
            row = conn.execute(
                "SELECT code FROM rooms ORDER BY updated_at DESC LIMIT 1"
            ).fetchone()
            conn.close()
            return row["code"] if row else None

    def get_room(self, code: str):
        code = code.upper().strip()
        with self.lock:
            conn = self._conn()
            room = conn.execute(
                "SELECT * FROM rooms WHERE code = ?", (code,)
            ).fetchone()
            if not room:
                conn.close()
                return None

            players_rows = conn.execute(
                "SELECT player_id, data_json FROM players WHERE room_code = ?",
                (code,),
            ).fetchall()
            events_rows = conn.execute(
                "SELECT id, data_json FROM events WHERE room_code = ? ORDER BY ts DESC LIMIT 35",
                (code,),
            ).fetchall()
            conn.close()

            players = {}
            for r in players_rows:
                try:
                    players[r["player_id"]] = json.loads(r["data_json"])
                except Exception:
                    pass

            events = {}
            for r in reversed(events_rows):
                try:
                    events[r["id"]] = json.loads(r["data_json"])
                except Exception:
                    pass

            try:
                topics = json.loads(room["topics_json"])
            except Exception:
                topics = ["math", "relational", "logical", "precedence"]

            return {
                "code": room["code"],
                "status": room["status"],
                "durationSec": room["duration_sec"],
                "startedAt": room["started_at"],
                "remainingSec": room["remaining_sec"],
                "topics": topics,
                "resetVersion": room["reset_version"],
                "updatedAt": room["updated_at"],
                "serverTime": now_ms(),
                "players": players,
                "events": events,
            }

    def upsert_room(self, code: str, data: dict):
        code = code.upper().strip()
        ts = now_ms()
        with self.lock:
            conn = self._conn()
            existing = conn.execute(
                "SELECT * FROM rooms WHERE code = ?", (code,)
            ).fetchone()

            if existing:
                status = data.get("status", existing["status"])
                duration_sec = int(data.get("durationSec", existing["duration_sec"]))
                started_at = (
                    data["startedAt"] if "startedAt" in data else existing["started_at"]
                )
                remaining_sec = float(
                    data.get("remainingSec", existing["remaining_sec"])
                )
                topics_json = (
                    json.dumps(data["topics"])
                    if "topics" in data
                    else existing["topics_json"]
                )
                reset_version = int(
                    data.get("resetVersion", existing["reset_version"])
                )
                conn.execute(
                    """
                    UPDATE rooms
                    SET status=?, duration_sec=?, started_at=?, remaining_sec=?,
                        topics_json=?, reset_version=?, updated_at=?
                    WHERE code=?
                    """,
                    (
                        status,
                        duration_sec,
                        started_at,
                        remaining_sec,
                        topics_json,
                        reset_version,
                        ts,
                        code,
                    ),
                )
            else:
                duration_sec = int(data.get("durationSec", 600))
                conn.execute(
                    """
                    INSERT INTO rooms (code, status, duration_sec, started_at, remaining_sec, topics_json, reset_version, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        code,
                        data.get("status", "lobby"),
                        duration_sec,
                        data.get("startedAt", None),
                        float(data.get("remainingSec", duration_sec)),
                        json.dumps(
                            data.get(
                                "topics",
                                ["math", "relational", "logical", "precedence"],
                            )
                        ),
                        int(data.get("resetVersion", 1)),
                        ts,
                    ),
                )
            conn.commit()
            conn.close()
        self._broadcast(code)
        return self.get_room(code)

    def reset_room(self, code: str, duration_sec=None):
        code = code.upper().strip()
        ts = now_ms()
        with self.lock:
            conn = self._conn()
            existing = conn.execute(
                "SELECT * FROM rooms WHERE code = ?", (code,)
            ).fetchone()
            if existing:
                dur = int(duration_sec) if duration_sec else existing["duration_sec"]
                new_ver = existing["reset_version"] + 1
                conn.execute(
                    """
                    UPDATE rooms
                    SET status='lobby', duration_sec=?, started_at=NULL,
                        remaining_sec=?, reset_version=?, updated_at=?
                    WHERE code=?
                    """,
                    (dur, float(dur), new_ver, ts, code),
                )
            else:
                dur = int(duration_sec) if duration_sec else 600
                conn.execute(
                    """
                    INSERT INTO rooms (code, status, duration_sec, started_at, remaining_sec, topics_json, reset_version, updated_at)
                    VALUES (?, 'lobby', ?, NULL, ?, '["math","relational","logical","precedence"]', 1, ?)
                    """,
                    (code, dur, float(dur), ts),
                )
            conn.execute("DELETE FROM players WHERE room_code = ?", (code,))
            conn.execute("DELETE FROM events WHERE room_code = ?", (code,))
            conn.commit()
            conn.close()
        self._broadcast(code)
        return self.get_room(code)

    def upsert_player(self, code: str, player_id: str, player_data: dict):
        code = code.upper().strip()
        ts = now_ms()
        with self.lock:
            conn = self._conn()
            room = conn.execute(
                "SELECT code FROM rooms WHERE code = ?", (code,)
            ).fetchone()
            if not room:
                conn.execute(
                    """
                    INSERT INTO rooms (code, status, duration_sec, started_at, remaining_sec, topics_json, reset_version, updated_at)
                    VALUES (?, 'lobby', 600, NULL, 600, '["math","relational","logical","precedence"]', 1, ?)
                    """,
                    (code, ts),
                )

            existing = conn.execute(
                "SELECT data_json FROM players WHERE room_code=? AND player_id=?",
                (code, player_id),
            ).fetchone()
            merged = {}
            if existing:
                try:
                    merged = json.loads(existing["data_json"])
                except Exception:
                    merged = {}

            # Eğer öğretmen oyuncuyu attıysa, oyuncunun kendi güncellemesi kicked=True bayrağını silemez
            was_kicked = merged.get("kicked", False)
            merged.update(player_data)
            if was_kicked and not player_data.get("_adminOverride"):
                merged["kicked"] = True
            merged.pop("_adminOverride", None)
            merged["id"] = player_id
            merged["lastSeen"] = ts

            conn.execute(
                """
                INSERT INTO players (room_code, player_id, data_json, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(room_code, player_id)
                DO UPDATE SET data_json=excluded.data_json, updated_at=excluded.updated_at
                """,
                (code, player_id, json.dumps(merged, ensure_ascii=False), ts),
            )
            conn.execute("UPDATE rooms SET updated_at=? WHERE code=?", (ts, code))
            conn.commit()
            conn.close()
        self._broadcast(code)
        return merged

    def delete_player(self, code: str, player_id: str):
        code = code.upper().strip()
        ts = now_ms()
        with self.lock:
            conn = self._conn()
            conn.execute(
                "DELETE FROM players WHERE room_code=? AND player_id=?",
                (code, player_id),
            )
            conn.execute("UPDATE rooms SET updated_at=? WHERE code=?", (ts, code))
            conn.commit()
            conn.close()
        self._broadcast(code)

    def add_event(self, code: str, event_data: dict):
        code = code.upper().strip()
        ts = now_ms()
        ev_id = event_data.get("id") or f"ev_{ts}_{os.urandom(3).hex()}"
        event_data["id"] = ev_id
        event_data["ts"] = ts
        with self.lock:
            conn = self._conn()
            conn.execute(
                "INSERT OR REPLACE INTO events (id, room_code, data_json, ts) VALUES (?, ?, ?, ?)",
                (ev_id, code, json.dumps(event_data, ensure_ascii=False), ts),
            )
            # Eski olayları temizle (son 50 kalsın)
            conn.execute(
                """
                DELETE FROM events WHERE room_code = ? AND id NOT IN (
                    SELECT id FROM events WHERE room_code = ? ORDER BY ts DESC LIMIT 50
                )
                """,
                (code, code),
            )
            conn.execute("UPDATE rooms SET updated_at=? WHERE code=?", (ts, code))
            conn.commit()
            conn.close()
        self._broadcast(code)
        return event_data


store = RoomStore(DB_PATH)
SERVER_PORT = DEFAULT_PORT


class TowerRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        # Sessiz ama hataları gösteren log
        if args and str(args[1]).startswith(("4", "5")):
            sys.stderr.write(f"[HTTP] {self.address_string()} - {format % args}\n")

    def _send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header(
            "Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        )
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            ips = get_lan_ips()
            urls = [f"http://{ip}:{SERVER_PORT}" for ip in ips]
            self._send_json(
                {
                    "ok": True,
                    "mode": "lan",
                    "serverTime": now_ms(),
                    "lanUrls": urls,
                    "localUrl": f"http://localhost:{SERVER_PORT}",
                    "latestRoom": store.get_latest_room_code(),
                }
            )
            return

        if path == "/api/rooms/latest":
            self._send_json({"code": store.get_latest_room_code()})
            return

        if path == "/api/stream":
            room_code = (qs.get("room", [""])[0] or "").upper().strip()
            if not room_code:
                self._send_json({"error": "room parametresi gerekli"}, 400)
                return
            self._handle_sse(room_code)
            return

        if path.startswith("/api/room/"):
            parts = [p for p in path.split("/") if p]
            if len(parts) == 3:
                code = urllib.parse.unquote(parts[2]).upper()
                room = store.get_room(code)
                if not room:
                    self._send_json({"exists": False, "room": None}, 404)
                else:
                    self._send_json({"exists": True, "room": room})
                return

        self._serve_static(path)

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]
        data = self._read_json()

        # PUT /api/room/<CODE>
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "room":
            code = urllib.parse.unquote(parts[2]).upper()
            room = store.upsert_room(code, data)
            self._send_json({"ok": True, "room": room})
            return

        # PUT /api/room/<CODE>/player/<PID>
        if (
            len(parts) == 5
            and parts[0] == "api"
            and parts[1] == "room"
            and parts[3] == "player"
        ):
            code = urllib.parse.unquote(parts[2]).upper()
            pid = urllib.parse.unquote(parts[4])
            player = store.upsert_player(code, pid, data)
            self._send_json({"ok": True, "player": player})
            return

        self._send_json({"error": "Not found"}, 404)

    def do_PATCH(self):
        parsed = urllib.parse.urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]
        data = self._read_json()

        if len(parts) == 3 and parts[0] == "api" and parts[1] == "room":
            code = urllib.parse.unquote(parts[2]).upper()
            room = store.upsert_room(code, data)
            self._send_json({"ok": True, "room": room})
            return

        self._send_json({"error": "Not found"}, 404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]
        data = self._read_json()

        # POST /api/room/<CODE>/reset
        if (
            len(parts) == 4
            and parts[0] == "api"
            and parts[1] == "room"
            and parts[3] == "reset"
        ):
            code = urllib.parse.unquote(parts[2]).upper()
            room = store.reset_room(code, data.get("durationSec"))
            self._send_json({"ok": True, "room": room})
            return

        # POST /api/room/<CODE>/event
        if (
            len(parts) == 4
            and parts[0] == "api"
            and parts[1] == "room"
            and parts[3] == "event"
        ):
            code = urllib.parse.unquote(parts[2]).upper()
            ev = store.add_event(code, data)
            self._send_json({"ok": True, "event": ev})
            return

        self._send_json({"error": "Not found"}, 404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]

        # DELETE /api/room/<CODE>/player/<PID>
        if (
            len(parts) == 5
            and parts[0] == "api"
            and parts[1] == "room"
            and parts[3] == "player"
        ):
            code = urllib.parse.unquote(parts[2]).upper()
            pid = urllib.parse.unquote(parts[4])
            store.delete_player(code, pid)
            self._send_json({"ok": True})
            return

        self._send_json({"error": "Not found"}, 404)

    def _handle_sse(self, room_code: str):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()

        q = store.subscribe(room_code)
        try:
            initial = store.get_room(room_code)
            if initial:
                msg = f"event: state\ndata: {json.dumps(initial, ensure_ascii=False)}\n\n"
                self.wfile.write(msg.encode("utf-8"))
                self.wfile.flush()

            while True:
                try:
                    payload = q.get(timeout=15)
                    msg = f"event: state\ndata: {payload}\n\n"
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            store.unsubscribe(room_code, q)

    def _serve_static(self, path: str):
        if path == "/" or path == "":
            rel_path = "index.html"
        else:
            rel_path = urllib.parse.unquote(path.lstrip("/"))

        full_path = os.path.normpath(os.path.join(BASE_DIR, rel_path))
        if not full_path.startswith(BASE_DIR) or not os.path.isfile(full_path):
            self.send_response(404)
            self.send_header("Content-Length", "9")
            self.end_headers()
            self.wfile.write(b"Not Found")
            return

        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype == "application/javascript":
            ctype += "; charset=utf-8"

        with open(full_path, "rb") as f:
            data = f.read()

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)


def main():
    global SERVER_PORT
    if len(sys.argv) > 1:
        try:
            SERVER_PORT = int(sys.argv[1])
        except ValueError:
            pass

    server = ThreadingHTTPServer(("0.0.0.0", SERVER_PORT), TowerRequestHandler)
    ips = get_lan_ips()

    print("\n" + "=" * 62)
    print("  🏗️  KULE TANGO - ÇOK OYUNCULU SINIF YARIŞMASI SUNUCUSU")
    print("=" * 62)
    print(f"  ✅ Sunucu çalışıyor (SQLite Veritabanı: tower_tango.db)")
    print(f"  💻 Bu bilgisayar : http://localhost:{SERVER_PORT}")
    for ip in ips:
        print(f"  🌐 Sınıf ağı (LAN): http://{ip}:{SERVER_PORT}")
    print("  🔑 Öğretmen Şifresi: gg1234")
    print("  🛑 Kapatmak için Ctrl + C tuşlarına basın.")
    print("=" * 62 + "\n")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu kapatılıyor...")
        server.server_close()


if __name__ == "__main__":
    main()
