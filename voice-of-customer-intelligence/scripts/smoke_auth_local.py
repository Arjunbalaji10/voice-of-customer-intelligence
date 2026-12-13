"""Launch the built frontend on loopback; exercise only no-session/invalid flows.

No login/signup/exchange request reaches Supabase: credentials are never sent.
The temporary server is always terminated. No browser or extra dependency needed.
"""

import json
import os
from pathlib import Path
import subprocess
import time
import urllib.error
import urllib.request
from urllib.parse import urljoin


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main():
    root = Path(__file__).resolve().parents[1]
    origin = "http://127.0.0.1:3107"
    env = dict(os.environ, VOC_APP_ORIGIN=origin, VOC_AUTH_SIGNUP_ENABLED="false")
    # Bind failure must fail the test, never test a pre-existing server by mistake.
    import socket
    with socket.socket() as probe:
        try:
            probe.connect(("127.0.0.1", 3107))
        except ConnectionRefusedError:
            pass
        else:
            raise RuntimeError("Smoke-test port is already in use; choose an unused port.")
    process = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3107"],
                               cwd=root / "frontend", env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    opener = urllib.request.build_opener(NoRedirect())

    def call(path, method="GET", body=None, headers=None):
        request = urllib.request.Request(origin + path, data=body, method=method, headers=headers or {})
        try:
            return opener.open(request, timeout=10)
        except urllib.error.HTTPError as response:
            return response

    try:
        for _ in range(40):
            if process.poll() is not None:
                raise RuntimeError("Temporary frontend failed to start.")
            try:
                with call("/") as response:
                    if response.status == 200:
                        break
            except urllib.error.URLError:
                time.sleep(0.25)
        else:
            raise RuntimeError("Temporary frontend readiness deadline exceeded.")
        cases = [
            ("landing", "/", "GET", None, {}, 200),
            ("login page", "/login", "GET", None, {}, 200),
            ("signup page", "/signup", "GET", None, {}, 200),
            ("protected account", "/account", "GET", None, {}, 307),
            ("anonymous identity", "/api/auth/me", "GET", None, {}, 401),
            ("anonymous workspace", "/api/workspaces/11111111-1111-4111-8111-111111111111", "GET", None, {}, 401),
            ("callback without code", "/auth/callback", "GET", None, {}, 303),
            ("forged origin", "/api/auth/login", "POST", b"{}", {"Origin": "https://attacker.example", "Content-Type": "application/json"}, 403),
            ("invalid credentials shape", "/api/auth/login", "POST", b"{}", {"Origin": origin, "Content-Type": "application/json"}, 400),
            ("disabled signup", "/api/auth/signup", "POST", b"{}", {"Origin": origin, "Content-Type": "application/json"}, 403),
            ("GET cannot log out", "/api/auth/logout", "GET", None, {}, 405),
        ]
        for label, path, method, body, headers, expected in cases:
            with call(path, method, body, headers) as response:
                if response.status != expected:
                    raise AssertionError(f"{label}: expected {expected}, got {response.status}")
                if path.startswith("/api/") and expected != 405:
                    assert "no-store" in response.headers.get("Cache-Control", ""), label
                if label == "protected account":
                    assert urljoin(origin, response.headers.get("Location", "")) == origin + "/login"
                if label == "login page":
                    assert response.headers.get("X-Frame-Options") == "DENY"
                    assert response.headers.get("Referrer-Policy") == "no-referrer"
            print("PASS: " + label)
        print(json.dumps({"local_http_checks": len(cases), "live_auth_writes": 0}))
    finally:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


if __name__ == "__main__":
    main()
