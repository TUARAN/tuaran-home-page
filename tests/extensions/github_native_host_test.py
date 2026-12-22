"""Test gh HTTP response handling without contacting GitHub."""
from pathlib import Path
import runpy
import subprocess
import unittest
from unittest.mock import patch

host = runpy.run_path(str(Path(__file__).resolve().parents[2] /
    "tools/x-reply-clipboard-extension/github/native-host/ghia_gh_host.py"))


def response(status):
    return subprocess.CompletedProcess([], int(status >= 400), f"HTTP/2.0 {status} Status\n\n", "")


class GitHubHostTest(unittest.TestCase):
    @patch("subprocess.run")
    def test_star_then_verify(self, run):
        run.side_effect = [subprocess.CompletedProcess([], 0, "alice", ""),
                           response(404), response(204), response(204)]
        self.assertEqual(host["star_repo"]("other/demo", "alice"), {"already": False})
        self.assertIn("PUT", run.call_args_list[2].args[0])
        for call in run.call_args_list[1:]:
            self.assertIn("--include", call.args[0])

    @patch("subprocess.run")
    def test_status_and_errors(self, run):
        run.side_effect = [response(204), response(404), response(403),
                           subprocess.CompletedProcess([], 1, "", "offline")]
        self.assertTrue(host["starred"]("other/demo"))
        self.assertFalse(host["starred"]("other/demo"))
        with self.assertRaisesRegex(RuntimeError, "403"):
            host["starred"]("other/demo")
        with self.assertRaisesRegex(RuntimeError, "HTTP"):
            host["starred"]("other/demo")


if __name__ == "__main__":
    unittest.main()
