import os
import subprocess

import pytest

from conftest import ROOT


@pytest.mark.unit
def test_job_update_notifications_and_unread_counts():
    result = subprocess.run(
        [os.environ.get("MIAS_NODE", "node"), "--test", "tests/check-job-updates.mjs"],
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=120,
    )
    assert result.returncode == 0, result.stdout + result.stderr


@pytest.mark.unit
def test_brevo_email_transport():
    result = subprocess.run(
        [os.environ.get("MIAS_NODE", "node"), "--test", "tests/check-email-transport.mjs"],
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=60,
    )
    assert result.returncode == 0, result.stdout + result.stderr
