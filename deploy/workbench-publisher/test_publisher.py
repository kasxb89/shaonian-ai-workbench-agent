"""Exercise the publisher with temporary storage and synthetic files only."""

import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from io import BytesIO
import json
import os
from pathlib import Path
import secrets
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.parse import quote, urlsplit
from urllib.request import urlopen
from wsgiref.simple_server import make_server
from wsgiref.util import setup_testing_defaults

from publisher import from_env, make_app


ORIGIN = "https://works.example.org"
API = "/v1/workspaces/" + "a" * 64 + "/publications"
OTHER_API = "/v1/workspaces/" + "b" * 64 + "/publications"


def asset(path, content):
    return {"path": path, "base64": base64.b64encode(content).decode("ascii")}


def project(title="春天", folder="我的绘本"):
    return {
        "folder": folder,
        "title": title,
        "files": [asset("index.html", title.encode()), asset("素材/第 1 页.js", b"const a = 1")],
    }


class PublisherTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = str(Path(directory.name) / "publications.db")
        self.token = secrets.token_urlsafe(32)
        self.app = make_app(self.path, self.token, ORIGIN)

    def request(self, method, path, body=None, **override):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode()
        env = {}
        setup_testing_defaults(env)
        env.update({
            "REQUEST_METHOD": method,
            "PATH_INFO": path.encode().decode("latin-1"),
            "HTTP_AUTHORIZATION": "Bearer " + self.token if path.startswith("/v1/") else "",
            "CONTENT_TYPE": "application/json",
            "CONTENT_LENGTH": str(len(raw)),
            "wsgi.input": BytesIO(raw),
        })
        env.update(override)
        sent = []

        def start(status, headers):
            sent.append((int(status.split()[0]), dict(headers)))

        data = b"".join(self.app(env, start))
        self.assertEqual(len(sent), 1)
        return *sent[0], data

    def api(self, method="GET", path=API, body=None):
        status, headers, data = self.request(method, path, body)
        self.assertEqual(status, 200)
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(headers["Cache-Control"], "no-store")
        return json.loads(data)

    def test_anonymous_viewer_can_open_the_link_and_nested_assets_after_restart(self):
        entry = self.api("POST", body=project())
        self.assertRegex(entry["id"], r"^[0-9a-f]{32}$")
        path = "/p/" + entry["id"] + "/"
        self.assertEqual(entry["url"], ORIGIN + path)
        self.assertEqual(entry["title"], "春天")
        self.assertEqual(entry["fileCount"], 2)
        self.assertGreater(entry["publishedAt"], 0)
        self.app = make_app(self.path, self.token, ORIGIN)
        self.assertEqual(self.api(), {"items": [entry]})
        status, headers, body = self.request("GET", path)
        self.assertEqual((status, body.decode()), (200, "春天"))
        self.assertIn("text/html", headers["Content-Type"])
        self.assertIn("sandbox allow-scripts;", headers["Content-Security-Policy"])
        self.assertNotIn("allow-same-origin", headers["Content-Security-Policy"])
        self.assertIn("worker-src 'none'", headers["Content-Security-Policy"])
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(headers["Cache-Control"], "no-store")
        status, headers, body = self.request("HEAD", path)
        self.assertEqual((status, body), (200, b""))
        self.assertEqual(int(headers["Content-Length"]), len("春天".encode()))
        with make_server("127.0.0.1", 0, self.app) as server:
            server.timeout = 3
            worker = threading.Thread(target=server.handle_request)
            worker.start()
            try:
                local = f"http://127.0.0.1:{server.server_port}" + path + quote("素材/第 1 页.js")
                with urlopen(local, timeout=3) as response:
                    self.assertEqual(response.read(), b"const a = 1")
                    self.assertEqual(response.headers["Access-Control-Allow-Origin"], "*")
                    self.assertIn("text/javascript", response.headers["Content-Type"])
            finally:
                worker.join(timeout=4)

    def test_replace_keeps_link_removes_old_assets_and_sorts_latest_first(self):
        first = self.api("POST", body=project())
        another = self.api("POST", body=project("冬天", "小诗"))
        replacement = project("夏天")
        replacement["files"].pop()
        updated = self.api("POST", body=replacement)
        self.assertEqual(updated["url"], first["url"])
        self.assertGreater(updated["publishedAt"], another["publishedAt"])
        self.assertEqual(self.api()["items"], [updated, another])
        path = urlsplit(first["url"]).path
        self.assertEqual(self.request("GET", path)[2], "夏天".encode())
        self.assertEqual(self.request("GET", path + "素材/第 1 页.js")[0], 404)

    def test_distinct_workspaces_and_idempotent_withdrawal(self):
        first = self.api("POST", body=project())
        second = self.api("POST", OTHER_API, project())
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(self.request("DELETE", OTHER_API + "/" + first["id"])[0], 204)
        self.assertEqual(self.api()["items"], [first])
        for _ in range(2):
            status, _, data = self.request("DELETE", API + "/" + first["id"])
            self.assertEqual((status, data), (204, b""))
        self.assertEqual(self.api()["items"], [])
        self.assertEqual(self.api("GET", OTHER_API)["items"], [second])
        self.assertNotEqual(self.api("POST", body=project())["url"], first["url"])
        path = urlsplit(first["url"]).path
        for suffix in ["", "index.html", "素材/第 1 页.js"]:
            self.assertEqual(self.request("GET", path + suffix)[0], 404)

    def test_concurrent_publishes_to_one_folder_share_one_link(self):
        def publish(title):
            return self.api("POST", body=project(title))

        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(publish, ["一", "二", "三"]))
        self.assertEqual(len({entry["url"] for entry in results}), 1)
        latest = max(results, key=lambda entry: entry["publishedAt"])
        self.assertEqual(self.api()["items"], [latest])

    def test_failed_storage_update_keeps_prior_metadata_and_files(self):
        first = self.api("POST", body=project())
        with closing(sqlite3.connect(self.path)) as db:
            db.execute(
                "CREATE TRIGGER fail_install BEFORE INSERT ON files "
                "WHEN NEW.path = 'fail.js' BEGIN SELECT RAISE(ABORT, 'test interruption'); END"
            )
        update = project("不应写入")
        update["files"].append(asset("fail.js", b"x"))
        self.assertEqual(self.request("POST", API, update)[0], 503)
        self.assertEqual(self.api()["items"], [first])
        path = urlsplit(first["url"]).path
        self.assertEqual(self.request("GET", path)[2], "春天".encode())
        self.assertEqual(self.request("GET", path + "素材/第 1 页.js")[0], 200)

    def test_management_requires_the_token_and_public_urls_do_not_expose_management(self):
        entry = self.api("POST", body=project())
        for method, path in [("GET", API), ("POST", API), ("DELETE", API + "/" + entry["id"])]:
            for auth in ("", "Bearer invalid"):
                status, headers, _ = self.request(method, path, project(), HTTP_AUTHORIZATION=auth)
                self.assertEqual(status, 401)
                self.assertNotIn("Access-Control-Allow-Origin", headers)
        path = urlsplit(entry["url"]).path
        for unknown in ["/", "/p/", path + "素材/", path + "../index.html", path + "other.js"]:
            self.assertEqual(self.request("GET", unknown)[0], 404)
        self.assertEqual(self.request("DELETE", path)[0], 405)
        self.assertEqual(self.request("GET", path + "素材/第 1 页.js", HTTP_SERVICE_WORKER="script")[0], 403)
        self.assertEqual(self.api()["items"], [entry])

    def test_mobile_audio_supports_ranges(self):
        body = project()
        body["files"].append(asset("audio.mp3", b"0123456789"))
        path = urlsplit(self.api("POST", body=body)["url"]).path + "audio.mp3"
        status, headers, data = self.request("GET", path, HTTP_RANGE="bytes=0-1")
        self.assertEqual((status, data, headers["Content-Range"]), (206, b"01", "bytes 0-1/10"))
        self.assertEqual(self.request("GET", path, HTTP_RANGE="bytes=-3")[2], b"789")
        self.assertEqual(self.request("GET", path, HTTP_RANGE="bytes=8-")[2], b"89")
        self.assertEqual(self.request("GET", path, HTTP_RANGE="bytes=10-")[0], 416)

    def test_upload_constraints_count_decoded_bytes_and_bound_the_request(self):
        body = project()
        self.app = make_app(self.path, self.token, ORIGIN, max_files=1, max_bytes=3, max_body_bytes=500)
        self.assertEqual(self.request("POST", API, body)[0], 413)
        body["files"] = [asset("index.html", b"123")]
        self.assertEqual(self.request("POST", API, body)[0], 200)
        body["files"] = [asset("index.html", b"1234")]
        self.assertEqual(self.request("POST", API, body)[0], 413)
        self.assertEqual(self.request("POST", API, b" " * 501)[0], 413)
        self.assertEqual(self.request("POST", API, b"{}", CONTENT_LENGTH="3")[0], 400)
        self.assertEqual(self.request("POST", API, b"{}", CONTENT_TYPE="text/html")[0], 415)
        self.assertEqual(self.request("POST", API, b"{")[0], 400)

    def test_validation_rejects_unsafe_names_collisions_missing_entry_and_credentials(self):
        for path in ["../index.html", "/x.js", r"..\x.js", "con.txt", "a/%2f.js", ".git/config.js",
                     "node_modules/a.js", "private.py", "files/package.json", "vite.config.js",
                     "credentials.json", "a" * 253 + ".txt", "a/" * 16 + "x.js", "INDEX.HTML",
                     "index.html/x.js", "素材"]:
            with self.subTest(path=path):
                body = project()
                body["files"].append(asset(path, b"x"))
                self.assertEqual(self.request("POST", API, body)[0], 422)
        for item in [{"path": "x.js", "base64": "a==="}, {"path": "x.js", "base64": "YR=="},
                     asset("data.json", b'{"apiKey":"' + b"x" * 20 + b'"}'),
                     asset("bad.js", b"-----BEGIN " + b"PRIVATE KEY-----")]:
            body = project()
            body["files"].append(item)
            self.assertEqual(self.request("POST", API, body)[0], 422)
        for files in [[], [asset("index.html", b"")], [asset("other.html", b"x")]]:
            self.assertEqual(self.request("POST", API, {**project(), "files": files})[0], 422)
        self.assertEqual(self.api()["items"], [])

    def test_environment_factory_rejects_misconfiguration(self):
        config = {"WORKBENCH_PUBLISH_DB": self.path, "WORKBENCH_PUBLISH_TOKEN": self.token,
                  "WORKBENCH_PUBLISH_ORIGIN": "http://127.0.0.1:8800"}
        with patch.dict(os.environ, config, clear=True):
            self.app = from_env()
            self.assertEqual(self.api()["items"], [])
        for origin in ["http://works.example.org", ORIGIN + "/nested", ORIGIN + "?a=b", "https://u:p@a"]:
            with self.assertRaises(ValueError):
                make_app(self.path, self.token, origin)
        with self.assertRaises(ValueError):
            make_app(self.path, "short", ORIGIN)
        with self.assertRaises(ValueError):
            make_app(self.path, self.token, ORIGIN, max_files=0)


if __name__ == "__main__":
    unittest.main()
