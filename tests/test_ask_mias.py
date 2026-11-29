import pytest


@pytest.mark.browser
def test_ask_mias_launcher_on_public_pages(browser, base_url):
    page = browser.new_page(viewport={"width": 320, "height": 720})
    try:
        for path in ("/", "/services", "/contact"):
            page.goto(base_url + path, wait_until="networkidle")
            launcher = page.get_by_role("button", name="Ask Mias", exact=True)
            launcher.click()
            dialog = page.get_by_role("dialog", name="Ask Mias")
            dialog.get_by_role("textbox", name="Your message").wait_for()
            assert dialog.get_by_role("link", name="Contact Mias").is_visible()
            bounds = dialog.bounding_box()
            assert bounds and bounds["x"] >= 0 and bounds["x"] + bounds["width"] <= 320
            page.keyboard.press("Escape")
            dialog.wait_for(state="hidden")
            assert launcher.evaluate("element => document.activeElement === element")
    finally:
        page.context.close()
