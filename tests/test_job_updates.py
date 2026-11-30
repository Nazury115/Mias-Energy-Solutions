"""Spec: Ask Mias conversation and job updates, plus customer account improvements (29 November 2026)."""
import re

import pytest

from test_accounts import PASSWORD, customer, new_page, owner, sign_in
from test_jobs import accept_job, invite_customer, open_new_customer, request_job

pytestmark = pytest.mark.browser


def inbox_entry(page, base_url, kind, text):
    page.goto(base_url + "/dev/inbox", wait_until="networkidle")
    return page.locator(f'[data-email-kind="{kind}"]', has_text=text).first


def test_launcher_stays_off_sign_in_forms_and_password_can_be_shown(browser, base_url):
    page = new_page(browser)
    try:
        for path in ("/sign-in", "/sign-up", "/forgot-password"):
            page.goto(base_url + path, wait_until="networkidle")
            assert page.get_by_role("button", name="Ask Mias", exact=True).count() == 0
        page.goto(base_url + "/sign-in", wait_until="networkidle")
        field = page.get_by_label("Password")
        field.fill("typed-secret")
        page.get_by_role("button", name="Show characters").click()
        assert field.get_attribute("type") == "text"
        hide = page.get_by_role("button", name="Hide characters")
        assert hide.get_attribute("aria-pressed") == "true"
        hide.click()
        assert field.get_attribute("type") == "password"
        assert "↗" not in page.get_by_role("button", name="Sign in", exact=True).inner_text()
    finally:
        page.context.close()


def test_job_updates_reach_both_sides_with_new_markers(browser, base_url):
    reference, email, _ = request_job(browser, base_url)
    staff, _ = owner(browser, base_url)
    person = new_page(browser)
    try:
        job_url = accept_job(staff, base_url, reference)
        job = job_url.rsplit("/", 1)[1]
        open_new_customer(person, invite_customer(staff, base_url, job_url, email))

        staff.goto(job_url, wait_until="networkidle")
        staff.get_by_label("Message to customer").fill("We will visit on Thursday morning.")
        staff.get_by_role("button", name="Send message").click()
        staff.locator(".chat-bubble", has_text="We will visit on Thursday morning.").wait_for()
        sent = inbox_entry(staff, base_url, "job-update", "Thursday morning")
        assert sent.get_attribute("data-email-to") == email
        assert job in sent.inner_text()

        person.goto(base_url + "/account", wait_until="networkidle")
        assert person.locator(".account-jobs [data-new-count]").count() == 1
        assert re.search(r"\d+ new items? on your jobs", person.locator(".account-summary").inner_text())
        person.goto(base_url + "/account/jobs/" + job, wait_until="networkidle")
        person.get_by_label("Message to Mias").fill("Thursday suits us, thank you.")
        person.get_by_role("button", name="Send message").click()
        person.locator(".chat-bubble", has_text="Thursday suits us").wait_for()
        person.wait_for_timeout(500)
        person.goto(base_url + "/account", wait_until="networkidle")
        assert person.locator(".account-jobs [data-new-count]").count() == 0
        assert "up to date" in person.locator(".account-summary").inner_text()

        team = inbox_entry(staff, base_url, "team-job-activity", "Thursday suits us")
        assert job in team.inner_text()
        staff.goto(base_url + "/staff/jobs?q=" + job, wait_until="networkidle")
        assert staff.locator("tbody tr", has_text=job).locator("[data-new-count]").inner_text() == "1 new"
        staff.goto(job_url, wait_until="networkidle")
        staff.wait_for_timeout(500)
        staff.goto(base_url + "/staff/jobs?q=" + job, wait_until="networkidle")
        assert staff.locator("tbody tr", has_text=job).locator("[data-new-count]").count() == 0

        # Daily summary: routine updates wait for the evening email instead of going out immediately.
        staff.goto(job_url, wait_until="networkidle")
        style = staff.locator("form[data-update-style]")
        style.get_by_label(re.compile("Daily summary")).check()
        style.get_by_role("button", name="Save email style").click()
        style.get_by_role("status").wait_for()
        staff.get_by_label("Message to customer").fill("Pipes delivered to site.")
        staff.get_by_role("button", name="Send message").click()
        staff.locator(".chat-bubble", has_text="Pipes delivered to site.").wait_for()
        staff.goto(base_url + "/dev/inbox", wait_until="networkidle")
        assert staff.locator('[data-email-kind="job-update"]', has_text="Pipes delivered").count() == 0
        staff.get_by_role("button", name="Send daily summaries now").click()
        staff.get_by_role("status", name=re.compile("summar")).or_(staff.get_by_text(re.compile(r"summar(y|ies) sent"))).first.wait_for()
        digest = inbox_entry(staff, base_url, "job-digest", job)
        assert "Pipes delivered to site." in digest.text_content()

        # Customers can switch job emails off.
        person.goto(base_url + "/account", wait_until="networkidle")
        choice = person.locator("form[data-job-emails]")
        choice.get_by_role("checkbox").uncheck()
        choice.get_by_role("button", name="Save email choice").click()
        choice.get_by_text("Job update emails are off").wait_for()
    finally:
        for page in (staff, person):
            page.context.close()


def test_password_change_signs_out_other_devices(browser, base_url):
    first, email = customer(browser, base_url)
    second = new_page(browser)
    try:
        sign_in(second, base_url, email)
        second.wait_for_url("**/account")
        first.goto(base_url + "/account", wait_until="networkidle")
        form = first.locator("form[data-change-password]")
        form.get_by_label("Current password").fill("not-the-password")
        form.get_by_label("New password").fill("a-brand-new-passphrase")
        form.get_by_role("button", name="Change password").click()
        form.get_by_text("That isn’t your current password.").wait_for()
        form.get_by_label("Current password").fill(PASSWORD)
        form.get_by_label("New password").fill("a-brand-new-passphrase")
        form.get_by_role("button", name="Change password").click()
        first.get_by_role("status").filter(has_text="Password changed.").wait_for()
        first.goto(base_url + "/account", wait_until="networkidle")
        assert first.url.endswith("/account")
        second.goto(base_url + "/account", wait_until="networkidle")
        assert "/sign-in" in second.url
    finally:
        for page in (first, second):
            page.context.close()
