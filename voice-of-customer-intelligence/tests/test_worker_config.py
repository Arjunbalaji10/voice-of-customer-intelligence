"""Offline unit tests. No database connection or model imports."""

import unittest
from engine.security import WorkerConfigurationError, read_worker_config


class WorkerConfigTests(unittest.TestCase):
    def test_restricted_connection_requires_verified_tls(self):
        value = "postgresql://voc_worker_local:fixture-password@db.example.test/postgres?sslmode=verify-full&connect_timeout=10"
        config = read_worker_config({"VOC_WORKER_DATABASE_URL": value})
        self.assertEqual(config.database_url, value)
        self.assertNotIn("fixture-password", repr(config))
        self.assertEqual(config.log_level, "info")

    def test_rejects_admin_roles_missing_tls_duplicate_options_and_invalid_ports(self):
        for value in (
            "", "postgresql://postgres:secret@db.example.test/postgres?sslmode=verify-full",
            "postgresql://service_role:secret@db.example.test/postgres?sslmode=verify-full",
            "postgresql://voc_worker_local:secret@db.example.test/postgres",
            "postgresql://voc_worker_local:secret@db.example.test/postgres?sslmode=require",
            "postgresql://voc_worker_local:secret@db.example.test/postgres?sslmode=verify-full&sslmode=disable",
            "postgresql://voc_worker_local:secret@db.example.test:bad/postgres?sslmode=verify-full",
            "postgresql://voc_worker_local:secret@db.example.test/postgres?sslmode=verify-full&connect_timeout=60",
            "postgresql://voc_worker_local:secret@db.example.test/postgres?sslmode=verify-full&options=anything",
        ):
            with self.subTest(case=value.split(":", 1)[0]):
                with self.assertRaises(WorkerConfigurationError) as caught:
                    read_worker_config({"VOC_WORKER_DATABASE_URL": value})
                self.assertNotIn("secret", str(caught.exception))

    def test_rejects_payload_logging_levels(self):
        value = "postgresql://voc_worker_local:fixture@db.example.test/postgres?sslmode=verify-full"
        with self.assertRaises(WorkerConfigurationError):
            read_worker_config({"VOC_WORKER_DATABASE_URL": value, "VOC_LOG_LEVEL": "debug"})

    def test_pooler_login_keeps_explicit_worker_identity_prefix(self):
        value = "postgresql://voc_worker_local.projectref:fixture@pooler.example.test/postgres?sslmode=verify-full"
        self.assertEqual(read_worker_config({"VOC_WORKER_DATABASE_URL": value}).database_url, value)


if __name__ == "__main__":
    unittest.main()
