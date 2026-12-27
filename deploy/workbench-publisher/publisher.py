"""WSGI receiver for static Youth AI Workbench projects on a dedicated origin."""

from __future__ import annotations

import base64
import binascii
from contextlib import closing
from dataclasses import dataclass
from http import HTTPStatus
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import unicodedata
from urllib.parse import urlsplit


_ADMIN = re.compile(r"/v1/workspaces/([a-f0-9]{64})/publications(?:/([a-f0-9]{32}))?")
_ASSET = re.compile(r"/p/([a-f0-9]{32})/(.*)")
_UNSAFE = re.compile(r'[\\/:*?"<>|#%\x00-\x1f\x7f]')
_DEVICE = re.compile(r"(?:con|prn|aux|nul|(?:com|lpt)[1-9])(?:\.|$)", re.I)
_EXCLUDED = re.compile(
    r"(?:package|package-lock|npm-shrinkwrap|(?:ts|js)config.*|composer|secrets?|"
    r"credentials|service-account.*)\.json|.*\.config\.(?:js|mjs|json)", re.I,
)
_PRIVATE = re.compile(rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{20,}")
_ASSIGNMENT = re.compile(
    rb"""\b(?:api[_-]?key|secret[_-]?key|client[_-]?secret|access[_-]?token)["']?\s*"""
    rb"""[:=]\s*["'\x60][a-z0-9_+/.=-]{16,}["'\x60]""", re.I,
)
_TYPES = {
    "html": "text/html", "htm": "text/html", "css": "text/css", "js": "text/javascript",
    "mjs": "text/javascript", "json": "application/json", "webmanifest": "application/manifest+json",
    "txt": "text/plain", "csv": "text/csv", "svg": "image/svg+xml", "png": "image/png",
    "apng": "image/apng", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif",
    "webp": "image/webp", "avif": "image/avif", "ico": "image/vnd.microsoft.icon", "bmp": "image/bmp",
    "mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg", "oga": "audio/ogg",
    "m4a": "audio/mp4", "flac": "audio/flac", "aac": "audio/aac", "mp4": "video/mp4",
    "m4v": "video/mp4", "webm": "video/webm", "ogv": "video/ogg", "vtt": "text/vtt",
    "woff": "font/woff", "woff2": "font/woff2", "ttf": "font/ttf", "otf": "font/otf",
    "wasm": "application/wasm", "glb": "model/gltf-binary", "gltf": "model/gltf+json",
    "bin": "application/octet-stream",
}

_SCHEMA = """
CREATE TABLE IF NOT EXISTS publications (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    folder TEXT NOT NULL,
    title TEXT NOT NULL,
    publishedAt INTEGER NOT NULL,
    fileCount INTEGER NOT NULL,
    UNIQUE (scope, folder)
);
CREATE INDEX IF NOT EXISTS publications_by_date ON publications (scope, publishedAt DESC);
CREATE TABLE IF NOT EXISTS files (
    publication TEXT NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    content BLOB NOT NULL,
    PRIMARY KEY (publication, path)
);
"""


@dataclass(frozen=True)
class Limits:
    """Upload limits apply to a single complete static snapshot."""

    files: int
    decoded: int
    body: int


class Rejected(Exception):
    """An expected HTTP error with a stable public code and no request data."""

    def __init__(self, status: int, code: str):
        self.status = status
        self.code = code
        super().__init__(code)


def _component(value: str) -> bool:
    return bool(
        value and len(value) <= 255 and not value.startswith(".") and not value.endswith((" ", "."))
        and len(value.encode("utf-8")) <= 255
        and not _UNSAFE.search(value) and not _DEVICE.match(value)
    )


def _static_path(path: str) -> bool:
    if len(path) > 1024 or len(path.encode("utf-8")) > 1024:
        return False
    parts = path.split("/")
    return (
        len(parts) <= 16 and all(
            _component(part) and part.lower() not in {"node_modules", "bower_components", "__pycache__"}
            for part in parts
        )
        and not _EXCLUDED.fullmatch(parts[-1])
        and "." in parts[-1] and parts[-1].rsplit(".", 1)[1].lower() in _TYPES
    )


def _files(items: object, limits: Limits) -> dict[str, bytes]:
    if not isinstance(items, list):
        raise Rejected(422, "invalid-files")
    if len(items) > limits.files:
        raise Rejected(413, "too-large")
    files: dict[str, bytes] = {}
    entries: dict[str, str] = {}
    remaining = limits.decoded
    for item in items:
        if not isinstance(item, dict) or set(item) != {"path", "base64"}:
            raise Rejected(422, "invalid-files")
        path, data = item["path"], item["base64"]
        if not isinstance(path, str) or not _static_path(path):
            raise Rejected(422, "unsafe")
        prefix = ""
        for part in path.split("/"):
            prefix += part
            key = unicodedata.normalize("NFC", prefix).lower()
            if key in entries and (prefix == path or entries[key] != prefix + "/"):
                raise Rejected(422, "duplicate-path")
            if prefix != path:
                prefix += "/"
            entries[key] = prefix
        if not isinstance(data, str) or not data.isascii():
            raise Rejected(422, "invalid-base64")
        if len(data) > 4 * ((remaining + 2) // 3):
            raise Rejected(413, "too-large")
        try:
            content = base64.b64decode(data, validate=True)
        except binascii.Error as error:
            raise Rejected(422, "invalid-base64") from error
        remaining -= len(content)
        if remaining < 0:
            raise Rejected(413, "too-large")
        if base64.b64encode(content).decode("ascii") != data:
            raise Rejected(422, "invalid-base64")
        if _PRIVATE.search(content) or _ASSIGNMENT.search(content):
            raise Rejected(422, "unsafe")
        files[path] = content
    if not files.get("index.html"):
        raise Rejected(422, "missing")
    return files


def _snapshot(environ: dict, limits: Limits) -> tuple[str, str, dict[str, bytes]]:
    if environ.get("CONTENT_TYPE", "").split(";")[0].strip().lower() != "application/json":
        raise Rejected(415, "expected-json")
    length = environ.get("CONTENT_LENGTH", "")
    if not re.fullmatch(r"[0-9]+", length):
        raise Rejected(400, "missing-length")
    if len(length) > 12 or int(length) > limits.body:
        raise Rejected(413, "too-large")
    raw = environ["wsgi.input"].read(int(length))
    if len(raw) != int(length):
        raise Rejected(400, "incomplete-upload")
    try:
        item = json.loads(raw.decode("utf-8"))
    except (ValueError, RecursionError) as error:
        raise Rejected(400, "invalid-json") from error
    if not isinstance(item, dict) or set(item) != {"folder", "title", "files"}:
        raise Rejected(422, "invalid-project")
    folder, title = item["folder"], item["title"]
    if not isinstance(folder, str) or not _component(folder):
        raise Rejected(422, "invalid-folder")
    if not isinstance(title, str) or not title.strip() or len(title) > 256 or "\x00" in title:
        raise Rejected(422, "invalid-title")
    return folder, title, _files(item["files"], limits)


def _install(db: sqlite3.Connection, scope: str, folder: str, title: str, files: dict[str, bytes]) -> dict:
    """Read the previous URL under the same write lock that replaces all its files."""
    db.execute("BEGIN IMMEDIATE")
    previous = db.execute("SELECT id FROM publications WHERE scope=? AND folder=?", (scope, folder)).fetchone()
    work_id = previous[0] if previous else secrets.token_hex(16)
    last = db.execute("SELECT MAX(publishedAt) FROM publications WHERE scope=?", (scope,)).fetchone()[0]
    published_at = max(time.time_ns() // 1_000_000, (last or 0) + 1)
    db.execute(
        "INSERT INTO publications VALUES (?,?,?,?,?,?) "
        "ON CONFLICT(scope,folder) DO UPDATE SET title=excluded.title, "
        "publishedAt=excluded.publishedAt, fileCount=excluded.fileCount",
        (work_id, scope, folder, title, published_at, len(files)),
    )
    db.execute("DELETE FROM files WHERE publication=?", (work_id,))
    db.executemany(
        "INSERT INTO files VALUES (?,?,?)",
        ((work_id, path, content) for path, content in files.items()),
    )
    return dict(id=work_id, folder=folder, title=title, publishedAt=published_at, fileCount=len(files))


def _asset(db: sqlite3.Connection, work_id: str, path: str, origin: str, environ: dict):
    if environ["REQUEST_METHOD"] not in {"HEAD", "GET"}:
        raise Rejected(405, "method-not-allowed")
    if environ.get("HTTP_SERVICE_WORKER") or environ.get("HTTP_SEC_FETCH_DEST") == "serviceworker":
        raise Rejected(403, "workers-disabled")
    if not _static_path(path):
        raise Rejected(404, "not-found")
    row = db.execute("SELECT content FROM files WHERE publication=? AND path=?", (work_id, path)).fetchone()
    if row is None:
        raise Rejected(404, "not-found")
    content = row[0]
    mime = _TYPES[path.rsplit(".", 1)[1].lower()]
    if mime.startswith("text/") or mime == "image/svg+xml":
        mime += "; charset=utf-8"
    root = f"{origin}/p/{work_id}/"
    # Sandboxed documents get an opaque origin. Public files allow CORS for local modules and fetch.
    headers = [
        ("Content-Type", mime),
        ("Access-Control-Allow-Origin", "*"),
        ("Accept-Ranges", "bytes"),
        ("Content-Security-Policy", (
            "sandbox allow-scripts; default-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
            f"script-src 'unsafe-inline' 'wasm-unsafe-eval' {root}; style-src 'unsafe-inline' {root}; "
            f"font-src data: {root}; img-src data: blob: {root}; media-src data: blob: {root}; "
            f"connect-src {root}; worker-src 'none'; form-action 'none'"
        )),
        ("Referrer-Policy", "no-referrer"),
        ("X-Robots-Tag", "noindex, nofollow, noarchive"),
    ]
    # Mobile media players request small byte ranges before playing the file.
    requested = re.fullmatch(r"bytes=(\d{0,15})-(\d{0,15})", environ.get("HTTP_RANGE", ""))
    size = len(content)
    if requested and any(requested.groups()) and environ["REQUEST_METHOD"] == "GET":
        first, last = requested.groups()
        start = int(first) if first else max(0, size - int(last))
        end = min(int(last), size - 1) if first and last else size - 1
        if start > end:
            return 416, [*headers, ("Content-Range", f"bytes */{size}")], b""
        return 206, [*headers, ("Content-Range", f"bytes {start}-{end}/{size}")], content[start:end + 1]
    return 200, headers, content


def _json(status: int, data: dict):
    return status, [("Content-Type", "application/json; charset=utf-8")], json.dumps(data).encode()


def _origin(value: str) -> str:
    parsed = urlsplit(value)
    if (
        not re.fullmatch(r"https?://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/?", value)
        or not parsed.hostname or parsed.port == 0
        or (parsed.scheme != "https" and parsed.hostname != "127.0.0.1")
    ):
        raise ValueError("Choose an HTTPS origin without a path or an HTTP loopback test origin")
    return value.rstrip("/")


def make_app(db_path: str, token: str, public_origin: str, *, max_files: int = 300,
             max_bytes: int = 20 * 1024 * 1024, max_body_bytes: int = 32 * 1024 * 1024):
    """Create a WSGI app with per-request connections to a persistent SQLite database."""
    if not re.fullmatch(r"[!-~]{32,}", token):
        raise ValueError("A publishing token needs at least 32 visible ASCII characters")
    if not db_path or db_path == ":memory:":
        raise ValueError("A persistent SQLite file is required")
    if min(max_files, max_bytes, max_body_bytes) < 1:
        raise ValueError("All publishing limits must be positive")
    origin = _origin(public_origin)
    limits = Limits(max_files, max_bytes, max_body_bytes)
    expected = ("Bearer " + token).encode("ascii")
    with closing(sqlite3.connect(db_path)) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(_SCHEMA)

    def linked(item):
        return {**item, "url": f"{origin}/p/{item['id']}/"}

    def dispatch(environ):
        path = environ["PATH_INFO"].encode("latin-1").decode("utf-8")
        asset = _ASSET.fullmatch(path)
        if asset:
            with closing(sqlite3.connect(db_path)) as db:
                return _asset(db, asset[1], asset[2] or "index.html", origin, environ)
        admin = _ADMIN.fullmatch(path)
        if not admin:
            raise Rejected(404, "not-found")
        if not hmac.compare_digest(environ.get("HTTP_AUTHORIZATION", "").encode(), expected):
            raise Rejected(401, "unauthorized")
        scope, work_id = admin.groups()
        method = environ["REQUEST_METHOD"]
        with closing(sqlite3.connect(db_path)) as db, db:
            db.execute("PRAGMA foreign_keys=ON")
            if work_id and method == "DELETE":
                db.execute("DELETE FROM publications WHERE scope=? AND id=?", (scope, work_id))
                return 204, [], b""
            if not work_id and method == "POST":
                return _json(200, linked(_install(db, scope, *_snapshot(environ, limits))))
            if not work_id and method == "GET":
                db.row_factory = sqlite3.Row
                rows = db.execute(
                    "SELECT id, folder, title, publishedAt, fileCount FROM publications "
                    "WHERE scope=? ORDER BY publishedAt DESC", (scope,),
                )
                return _json(200, {"items": [linked(dict(row)) for row in rows]})
            raise Rejected(405, "method-not-allowed")

    def application(environ, start_response):
        try:
            status, headers, data = dispatch(environ)
        except Rejected as error:
            status, headers, data = _json(error.status, {"error": error.code})
            if status == 401:
                headers.append(("WWW-Authenticate", "Bearer"))
        except UnicodeError:
            status, headers, data = _json(400, {"error": "invalid-encoding"})
        except sqlite3.Error:
            status, headers, data = _json(503, {"error": "storage-unavailable"})
        headers.extend([("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")])
        if status != 204:
            headers.append(("Content-Length", str(len(data))))
        start_response(f"{status} {HTTPStatus(status).phrase}", headers)
        return [] if status == 204 or environ["REQUEST_METHOD"] == "HEAD" else [data]

    return application


def from_env():
    """Gunicorn app factory. All three required values are set by the server operator."""
    return make_app(
        os.environ["WORKBENCH_PUBLISH_DB"],
        os.environ["WORKBENCH_PUBLISH_TOKEN"],
        os.environ["WORKBENCH_PUBLISH_ORIGIN"],
        max_files=int(os.environ.get("WORKBENCH_PUBLISH_MAX_FILES", 300)),
        max_bytes=int(os.environ.get("WORKBENCH_PUBLISH_MAX_BYTES", 20 * 1024 * 1024)),
        max_body_bytes=int(os.environ.get("WORKBENCH_PUBLISH_MAX_BODY_BYTES", 32 * 1024 * 1024)),
    )
