"""Spec: customers and partners strip refresh (30 November 2026)."""
import pytest

from test_accounts import new_page
from test_public_website import CUSTOMERS

pytestmark = pytest.mark.browser


def test_strip_pauses_keeps_names_and_fits_narrow_screens(browser, base_url):
    page = new_page(browser)
    try:
        page.goto(base_url + "/", wait_until="networkidle")
        strip = page.locator(".customers-section")
        track = strip.locator(".customer-track")
        assert track.evaluate("el => getComputedStyle(el).animationPlayState") == "running"
        pause = strip.get_by_role("button", name="Pause logos")
        pause.click()
        assert strip.get_by_role("button", name="Play logos").get_attribute("aria-pressed") == "true"
        assert track.evaluate("el => getComputedStyle(el).animationPlayState") == "paused"
        names = strip.locator(".customer-track ul:not([aria-hidden])").inner_text()
        for customer in CUSTOMERS:
            assert customer in names
        for width in (320, 390, 768, 1440):
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    finally:
        page.context.close()
