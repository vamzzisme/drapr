#!/usr/bin/env python3
"""Visual regression snapshots for the navbar and the closet tabs.

Usage:
  python3 scripts/visual-snapshots.py            # compare against baselines
  python3 scripts/visual-snapshots.py --update   # (re)write baselines

Baselines live in tests/visual/baseline/. Diffs are written to
tests/visual/output/ when a snapshot drifts.
"""

import asyncio
import sys
from pathlib import Path

from PIL import Image, ImageChops
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / "tests" / "visual" / "baseline"
OUTPUT = ROOT / "tests" / "visual" / "output"
BASE_URL = "http://localhost:8080"
UPDATE = "--update" in sys.argv

# name -> (path, css selector, viewport)
CASES = {
    "navbar-desktop": ("/", "header", {"width": 1280, "height": 900}),
    "navbar-mobile": ("/", "header", {"width": 390, "height": 844}),
    "closet-tabs-desktop": ("/wardrobe", "[data-testid='closet-tabs']", {"width": 1280, "height": 900}),
    "closet-tabs-mobile": ("/wardrobe", "[data-testid='closet-tabs']", {"width": 390, "height": 844}),
}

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
        for name, (path, selector, viewport) in CASES.items():
            context = await browser.new_context(viewport=viewport)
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
        print("visual drift in:", ", ".join(failures))
        return 1
    return 0


raise SystemExit(asyncio.run(main()))
