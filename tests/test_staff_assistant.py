"""Spec: Ask Mias for the company workspace (30 November 2026). The AI provider is not called here."""
import json
import time

import pytest

from test_accounts import owner
from test_jobs import accept_job, request_job

pytestmark = pytest.mark.browser


def hand_over(page, draft):
    page.evaluate("draft => { sessionStorage.setItem('mias-staff-draft', JSON.stringify(draft)); window.dispatchEvent(new Event('mias:staff-draft')); }",
                  {**draft, "at": int(time.time() * 1000)})


def test_staff_drafts_fill_the_job_forms_and_save_only_when_staff_confirm(browser, base_url):
    reference, _, _ = request_job(browser, base_url)
    staff, _ = owner(browser, base_url)
    try:
        job_url = accept_job(staff, base_url, reference)
        job = job_url.rsplit("/", 1)[1]
        staff.goto(job_url, wait_until="networkidle")

        hand_over(staff, {"action": "customer-update", "reference": job, "body": "Drafted: the pump arrives Thursday."})
        staff.get_by_role("status").filter(has_text="Drafted by Ask Mias").wait_for()
        assert staff.locator("#job-update").input_value() == "Drafted: the pump arrives Thursday."
        staff.reload(wait_until="networkidle")
        assert "the pump arrives Thursday" not in staff.locator("main").inner_text(), "a draft is never saved by itself"

        hand_over(staff, {"action": "job-change", "reference": job, "stage": "scheduled", "nextStep": "Install on Thursday", "reason": "Customer agreed the date"})
        staff.get_by_role("status").filter(has_text="Drafted by Ask Mias").wait_for()
        workflow = staff.locator("form[data-workflow-form]")
        assert workflow.locator("#job-stage").input_value() == "scheduled"
        assert workflow.locator("#job-next").input_value() == "Install on Thursday"
        workflow.get_by_role("button", name="Update job").click()
        workflow.get_by_text("Job updated.").wait_for()
        staff.reload(wait_until="networkidle")
        assert "Install on Thursday" in staff.locator(".job-overview").inner_text()

        # A draft for another job is ignored on this page.
        hand_over(staff, {"action": "customer-update", "reference": "JOB-00-OTHER", "body": "Wrong job"})
        staff.wait_for_timeout(300)
        assert staff.locator("#job-update").input_value() == ""
        assert json.loads(staff.evaluate("sessionStorage.getItem('mias-staff-draft')"))["reference"] == "JOB-00-OTHER"
    finally:
        staff.context.close()
