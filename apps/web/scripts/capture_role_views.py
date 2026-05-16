from pathlib import Path
from typing import Iterable

from playwright.sync_api import Page, expect, sync_playwright


BASE_URL = "http://localhost:4000"
OUTPUT_DIR = Path("apps/web/screenshots")


def login(page: Page, email: str, password: str) -> None:
  page.goto(BASE_URL, wait_until="networkidle")
  page.locator("#email").fill(email)
  page.locator("#password").fill(password)
  page.locator("#login-form button[type='submit']").click()
  expect(page.locator("#app-view")).to_be_visible()


def capture(page: Page, file_name: str) -> Path:
  OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
  target = OUTPUT_DIR / file_name
  page.screenshot(path=str(target), full_page=True)
  return target


def logout(page: Page) -> None:
  page.locator("#logout-button").click()
  expect(page.locator("#auth-view")).to_be_visible()


def option_values(page: Page) -> Iterable[str]:
  return page.evaluate(
    "() => Array.from(document.querySelectorAll('#portal-selector option')).map(o => o.value)",
  )


def option_text_for_value(page: Page, value: str) -> str:
  return page.evaluate(
    "(v) => { const o = Array.from(document.querySelectorAll('#portal-selector option')).find(x => x.value === v); return o ? o.textContent || '' : ''; }",
    value,
  )


def run() -> None:
  with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(viewport={"width": 1500, "height": 980})
    page = context.new_page()

    generated: list[Path] = []

    # Admin + Municipality portal views (same account with multi-role)
    login(page, "admin@sport2edu.local", "Password123!")
    generated.append(capture(page, "role_administrator.png"))

    portal_values = list(option_values(page))
    for value in portal_values:
      label = option_text_for_value(page, value).lower()
      if "primarie" in label or "deconturi" in label or "municipality" in label:
        page.locator("#portal-selector").select_option(value=value)
        page.wait_for_timeout(350)
        generated.append(capture(page, "role_municipality.png"))
        break
    logout(page)

    # Affiliate portal view
    login(page, "manager@club.local", "Password123!")
    generated.append(capture(page, "role_affiliate.png"))
    logout(page)

    # School portal view
    login(page, "school.validator@school.local", "Password123!")
    generated.append(capture(page, "role_school.png"))
    logout(page)

    # Parent portal view
    login(page, "parent@family.local", "Password123!")
    generated.append(capture(page, "role_parent.png"))
    logout(page)

    context.close()
    browser.close()

    print("Generated screenshots:")
    for path in generated:
      print(path.as_posix())


if __name__ == "__main__":
  run()
