import os
import subprocess

import pytest

from conftest import ROOT


@pytest.mark.unit
def test_assistant_with_mocked_openai_transport():
    result = subprocess.run(
        [os.environ.get("MIAS_NODE", "node"), "--test", "tests/check-ai-assistant.mjs"],
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=90,
    )
    assert result.returncode == 0, result.stdout + result.stderr
