"""Opt-in READ-ONLY integration tests, skipped unless explicitly approved.

Requires pre-existing non-customer fixtures and user sessions in an approved
isolated project. Never creates accounts, rows, buckets or changes policies.
No .env.local is loaded and no production credentials are reused.
"""

import json
import os
import re
import unittest
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


APPROVED = (os.environ.get("VOC_LIVE_TEST_APPROVED") == "READ_ONLY_APPROVED"
            and os.environ.get("VOC_TEST_ENVIRONMENT") == "isolated")


@unittest.skipUnless(APPROVED, "Live tests require explicit isolated read-only approval and fixtures.")
class LiveOwnerIsolationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.url = os.environ.get("VOC_TEST_SUPABASE_URL", "").rstrip("/")
        cls.key = os.environ.get("VOC_TEST_PUBLISHABLE_KEY", "")
        cls.a = os.environ.get("VOC_TEST_OWNER_A_TOKEN", "")
        cls.b = os.environ.get("VOC_TEST_OWNER_B_TOKEN", "")
        cls.workspace_a = os.environ.get("VOC_TEST_WORKSPACE_A_ID", "")
        cls.workspace_b = os.environ.get("VOC_TEST_WORKSPACE_B_ID", "")
        parsed = urlsplit(cls.url)
        if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
                or parsed.path or parsed.query or parsed.fragment
                or not cls.key.startswith("sb_publishable_") or not cls.a or not cls.b
                or cls.a == cls.b or cls.workspace_a == cls.workspace_b
                or not all(re.fullmatch(r"[0-9a-fA-F-]{36}", value) for value in (cls.workspace_a, cls.workspace_b))):
            raise RuntimeError("Isolated test configuration or pre-existing fixtures are missing/invalid.")

    def read(self, workspace, token=None):
        headers = {"apikey": self.key, "Accept": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        request = Request(self.url + "/rest/v1/workspaces?select=id&id=eq." + workspace, headers=headers, method="GET")
        try:
            with build_opener(NoRedirect()).open(request, timeout=10) as response:
                return response.status, json.loads(response.read(65536))
        except HTTPError as error:
            return error.code, None
        except (URLError, ValueError):
            self.fail("Read-only integration request failed; configuration/details suppressed.")

    def test_each_owner_can_read_own_fixture_and_not_the_other(self):
        for token, own, foreign in ((self.a, self.workspace_a, self.workspace_b), (self.b, self.workspace_b, self.workspace_a)):
            status, rows = self.read(own, token)
            self.assertEqual(status, 200, "Owner fixture must be visible before isolation is tested.")
            self.assertTrue(rows == [{"id": own}], "Expected exactly the owner's pre-existing fixture.")
            status, rows = self.read(foreign, token)
            self.assertEqual(status, 200)
            self.assertTrue(rows == [], "Foreign fixture must be hidden by RLS.")

    def test_anonymous_has_no_workspace_access(self):
        status, _rows = self.read(self.workspace_a)
        self.assertIn(status, (401, 403), "Prepared foundation requires anonymous table privilege denial.")
