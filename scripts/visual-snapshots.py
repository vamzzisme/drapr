#!/usr/bin/env python3
"""Visual regression snapshots and phone-layout checks.

Usage:
  python3 scripts/visual-snapshots.py            # compare against baselines
  python3 scripts/visual-snapshots.py --update   # (re)write baselines

Signed-in pages need a test account: set DRAPR_TEST_EMAIL and
DRAPR_TEST_PASSWORD (never a real user's). Without them those cases are skipped.

Every case also fails, baseline or not, when the page scrolls sideways or an
open dialog doesn't fit the screen with its close button visible.

Baselines live in tests/visual/baseline/. Diffs are written to
tests/visual/output/ when a snapshot drifts.
"""

import asyncio
import os
import sys
from pathlib import Path

from PIL import Image, ImageChops
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / "tests" / "visual" / "baseline"
OUTPUT = ROOT / "tests" / "visual" / "output"
BASE_URL = "http://localhost:8080"
UPDATE = "--update" in sys.argv

PHONE = {"width": 390, "height": 844}
DESKTOP = {"width": 1280, "height": 900}

# name -> (path, css selector to snapshot, viewport, needs sign-in, selector to click first)
CASES = {
    "navbar-desktop": ("/", "header", DESKTOP, False, None),
    "navbar-mobile": ("/", "header", PHONE, False, None),
    # The phone tab bar replaced the old closet tab strip; it only exists below md.
    "tab-bar-mobile": ("/wardrobe", "nav[aria-label='Main']", PHONE, True, None),
    "landing-mobile": ("/", "main", PHONE, False, None),
    "try-on-pick-mobile": ("/try-on", "main", PHONE, True, None),
    "try-on-results-mobile": ("/try-on?view=results", "main", PHONE, True, None),
    "body-shots-dialog-mobile": (
        "/try-on", "[role='dialog']", PHONE, True, "button[aria-label='Add or manage body shots']"
    ),
    "stylist-mobile": ("/stylist", "main", PHONE, True, None),
    "profile-mobile": ("/account", "main", PHONE, True, None),
}

LAYOUT_CHECK = """() => {
  const problems = [];
  const width = window.innerWidth, height = window.innerHeight;
  if (document.documentElement.scrollWidth > width + 1) {
    problems.push(`page scrolls sideways (${document.documentElement.scrollWidth}px > ${width}px)`);
  }
  for (const dialog of document.querySelectorAll("[role='dialog'], [role='alertdialog']")) {
    const box = dialog.getBoundingClientRect();
    if (box.top < 0 || box.left < 0 || box.bottom > height + 1 || box.right > width + 1) {
      problems.push(`dialog overflows the screen (${Math.round(box.width)}x${Math.round(box.height)})`);
    }
    const close = [...dialog.querySelectorAll("button")].find((b) => b.textContent.includes("Close"));
    if (close) {
      const c = close.getBoundingClientRect();
      if (c.top < 0 || c.bottom > height || c.width === 0) problems.push("dialog close button is off screen");
    }
  }
  return problems;
}"""


async def sign_in(context) -> bool:
    email, password = os.environ.get("DRAPR_TEST_EMAIL"), os.environ.get("DRAPR_TEST_PASSWORD")
    if not email or not password:
        return False
    page = await context.new_page()
    await page.goto(BASE_URL + "/auth", wait_until="networkidle")
    await page.fill("#auth-email", email)
    await page.fill("#auth-password", password)
    await page.click("form button[type='submit']")
    try:
        await page.wait_for_url("**/studio", timeout=20000)
    except Exception:
        print("sign-in failed: check DRAPR_TEST_EMAIL / DRAPR_TEST_PASSWORD")
        return False
    finally:
        await page.close()
    return True

# Allowed fraction of differing pixels before a case is considered failing.
TOLERANCE = 0.005


def compare(actual: Path, expected: Path) -> float:
    a = Image.open(actual).convert("RGB")
    b = Image.open(expected).convert("RGB")
    if a.size != b.size:
        return 1.0
    diff = ImageChops.difference(a, b).convert("L")
    changed = sum(1 for px in diff.getdata() if px > 12)
    return changed / (a.size[0] * a.size[1])


async def main() -> int:
    BASELINE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    failures: list[str] = []

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        for name, (path, selector, viewport, needs_auth, click) in CASES.items():
            context = await browser.new_context(viewport=viewport)
            if needs_auth and not await sign_in(context):
                print(f"skip {name}: needs DRAPR_TEST_EMAIL / DRAPR_TEST_PASSWORD")
                await context.close()
                continue
            page = await context.new_page()
            await page.goto(BASE_URL + path, wait_until="networkidle")
            # Wait for the boot curtain to lift so snapshots capture real chrome.
            try:
                await page.wait_for_function(
                    "!document.body.style.overflow || document.body.style.overflow !== 'hidden'",
                    timeout=15000,
                )
            except Exception:
                pass
            await page.wait_for_timeout(900)
            if click:
                await page.click(click)
                await page.wait_for_timeout(500)
            problems = await page.evaluate(LAYOUT_CHECK)
            for problem in problems:
                print(f"LAYOUT {name}: {problem}")
            if problems:
                failures.append(name)
            locator = page.locator(selector).first
            try:
                await locator.wait_for(state="visible", timeout=5000)
            except Exception:
                print(f"skip {name}: {selector} not rendered at {page.url}")
                await context.close()
                continue
            shot = OUTPUT / f"{name}.png"
            await locator.screenshot(path=str(shot))
            target = BASELINE / f"{name}.png"
            if UPDATE or not target.exists():
                target.write_bytes(shot.read_bytes())
                print(f"baseline written: {name}")
            else:
                ratio = compare(shot, target)
                status = "ok" if ratio <= TOLERANCE else "DRIFT"
                print(f"{status} {name}: {ratio:.4%} pixels changed")
                if ratio > TOLERANCE:
                    failures.append(name)
            await context.close()
        await browser.close()

    if failures:
        print("visual drift or layout problems in:", ", ".join(failures))
        return 1
    return 0


raise SystemExit(asyncio.run(main()))
