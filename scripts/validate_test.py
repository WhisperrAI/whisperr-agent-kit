"""Tests for validate.py checks."""
import unittest

from validate import (
    INSTALL_SKILL_MAX_CHARS,
    INSTALL_SKILL_TERMS,
    install_skill_findings,
    openai_auth_findings,
    setup_start_findings,
    tool_count_findings,
    version_findings,
    without_server_extensions,
)

URL = "https://mcp.whisperr.net/plugin"


def server(auth):
    return {"type": "streamable-http", "url": URL, "extensions": {"com.openai": {"auth": auth}}}


class VersionFindingsTest(unittest.TestCase):
    def test_flags_whisperr_sdk_versions(self):
        for text in (
            "needs @whisperr/web 0.4.0 or later",
            "Swift package from v0.6.0",
            "# Swift / iOS (whisperr-swift 0.4+)",
            "It needs `@whisperr/react-native` 0.5 or later.",
            "Flutter whisperr 0.7.0",
        ):
            with self.subTest(text=text):
                self.assertEqual(len(version_findings(text)), 1)

    def test_reports_the_line(self):
        self.assertEqual(version_findings("intro\n\nweb 0.4.0"), [(3, "0.4.0")])

    def test_allows_other_products_and_urls(self):
        for text in (
            "Apple App Review guideline 4.5.4 needs consent",
            "# Flutter (Flutter 3.19+)",
            "`<pm> add @whisperr/node@<version>` (Node 18+).",
            "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
            "https://docs.whisperr.net/sdk-versions.json",
        ):
            with self.subTest(text=text):
                self.assertEqual(version_findings(text), [])


class OpenAIAuthTest(unittest.TestCase):
    def test_accepts_cimd_with_base_scopes(self):
        auth = {"type": "oauth", "client": {"mode": "cimd"}, "baseScopes": ["data:read", "changes:propose"]}
        self.assertEqual(openai_auth_findings(server(auth)), [])

    def test_requires_auth(self):
        self.assertEqual(len(openai_auth_findings({"type": "streamable-http", "url": URL})), 1)

    def test_rejects_bad_auth(self):
        for auth in (
            {"type": "oauth", "client": {"mode": "provided", "clientId": "x"}},
            {"type": "oauth", "client": {"mode": "cimd", "clientId": "x"}},
            {"type": "oauth", "client": {"mode": "cimd"}, "scopes": ["data:read"]},
            {"type": "oauth", "client": {"mode": "dcr"}, "baseScopes": ["data:write"]},
            {"type": "api_key", "client": {"mode": "dcr"}},
            {"type": "oauth", "client": "cimd"},
            "oauth",
        ):
            with self.subTest(auth=auth):
                self.assertTrue(openai_auth_findings(server(auth)))

    def test_schema_view_drops_only_server_extensions(self):
        doc = {"$schema": "s", "mcpServers": {"whisperr": server({"type": "oauth"})}}
        self.assertEqual(
            without_server_extensions(doc),
            {"$schema": "s", "mcpServers": {"whisperr": {"type": "streamable-http", "url": URL}}},
        )



class InstallSkillTest(unittest.TestCase):
    TERMS = " ".join(INSTALL_SKILL_TERMS)

    def test_limits_the_length(self):
        self.assertEqual(install_skill_findings(self.TERMS.ljust(INSTALL_SKILL_MAX_CHARS)), [])
        self.assertEqual(len(install_skill_findings(self.TERMS.ljust(INSTALL_SKILL_MAX_CHARS + 1))), 1)

    def test_requires_each_term(self):
        for term in INSTALL_SKILL_TERMS:
            with self.subTest(term=term):
                text = " ".join(t for t in INSTALL_SKILL_TERMS if t != term)
                self.assertEqual(install_skill_findings(text), [f"must mention `{term}`"])


class ToolCountTest(unittest.TestCase):
    def test_accepts_the_current_counts(self):
        self.assertEqual(tool_count_findings("README.md", "| 43 tools for the three skills | | 41 install tools |"), [])
        self.assertEqual(tool_count_findings("PUBLISHING.md", "every directory: 43 tools that"), [])

    def test_rejects_old_counts(self):
        self.assertEqual(len(tool_count_findings("README.md", "| 42 tools for the three skills | | 40 install tools |")), 2)
        self.assertEqual(len(tool_count_findings("PUBLISHING.md", "every directory: 42 tools that")), 1)


class SetupStartTest(unittest.TestCase):
    GUIDE = '`get_event_guide` with `format: "compact"`'

    def test_accepts_start_setup_and_compact_guide(self):
        self.assertEqual(setup_start_findings(f"`start_setup`, `get_required_events`, {self.GUIDE}"), [])

    def test_requires_start_setup_first(self):
        for text in (
            f"`get_required_events`, {self.GUIDE}",
            f"`get_required_events`, `start_setup`, {self.GUIDE}",
        ):
            with self.subTest(text=text):
                self.assertEqual(len(setup_start_findings(text)), 1)

    def test_requires_the_compact_guide(self):
        for guide in ("", "`get_event_guide`", '`get_event_guide` with `format: "full"`'):
            with self.subTest(guide=guide):
                self.assertEqual(len(setup_start_findings(f"`start_setup`, `get_required_events`, {guide}")), 1)


if __name__ == "__main__":
    unittest.main()
