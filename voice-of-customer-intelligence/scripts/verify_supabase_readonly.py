"""GET-only service metadata probe. Never prints configuration or payloads.

This does not test tenant permissions or inspect PostgreSQL catalogs. A hidden
bucket/table is not evidence that it does not exist. No user tokens are used.
"""

import json
import os
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main():
    config = {}
    env_file = Path(__file__).resolve().parents[1] / "frontend" / ".env.local"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            if line.strip() and not line.lstrip().startswith("#") and "=" in line:
                name, value = line.split("=", 1)
                config[name.strip()] = value.strip().strip('"').strip("'")
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", config.get("NEXT_PUBLIC_SUPABASE_URL", ""))
    key = os.environ.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", config.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", ""))
    parsed = urllib.parse.urlsplit(url)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username
            or parsed.password or parsed.query or parsed.fragment
            or parsed.path not in ("", "/") or not key.startswith("sb_publishable_")):
        print('{"error":"Public configuration missing or invalid; no requests sent"}')
        return 1
    opener = urllib.request.build_opener(NoRedirect())
    failed = False
    for label, path in (("auth_settings", "/auth/v1/settings"),
                        ("api_metadata", "/rest/v1/"),
                        ("storage_buckets", "/storage/v1/bucket")):
        req = urllib.request.Request(url.rstrip("/") + path,
                                     headers={"apikey": key, "Accept": "application/json"}, method="GET")
        try:
            with opener.open(req, timeout=10) as response:
                data = json.loads(response.read(1024 * 1024))
                result = {"check": label, "http_status": response.status}
                if label == "api_metadata" and isinstance(data, dict):
                    definitions = data.get("definitions", {})
                    result["visible_definitions"] = sorted(set(definitions) & {
                        "workspaces", "projects", "data_sources", "imports", "source_records"})
                if label == "storage_buckets" and isinstance(data, list):
                    result["visible_bucket_count"] = len(data)
                if label == "auth_settings" and isinstance(data, dict):
                    result["email_enabled"] = data.get("external", {}).get("email")
                    result["signup_disabled"] = data.get("disable_signup")
                    result["email_autoconfirm"] = data.get("mailer_autoconfirm")
                print(json.dumps(result))
        except urllib.error.HTTPError as error:
            failed = True
            print(json.dumps({"check": label, "http_status": error.code, "verified": False}))
        except urllib.error.URLError as error:
            failed = True
            reason = error.reason
            print(json.dumps({"check": label, "error_type": type(reason).__name__,
                              "errno": getattr(reason, "errno", None),
                              "winerror": getattr(reason, "winerror", None), "verified": False}))
        except (ValueError, OSError) as error:
            failed = True
            print(json.dumps({"check": label, "error_type": type(error).__name__, "verified": False}))
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
