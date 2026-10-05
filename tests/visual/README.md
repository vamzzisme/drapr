# Visual snapshots

Layout regressions are caught by `scripts/visual-snapshots.py` (Playwright + Pillow),
run against the dev server on http://localhost:8080.

```bash
pip install playwright pillow && playwright install chromium   # once
python3 scripts/visual-snapshots.py           # compare with baselines
python3 scripts/visual-snapshots.py --update  # accept new baselines
```

Signed-in pages need a **test** account (never a real user's):

```bash
DRAPR_TEST_EMAIL=... DRAPR_TEST_PASSWORD=... python3 scripts/visual-snapshots.py
```

Without those, signed-in cases are skipped.

Cases: navbar (390px and 1280px), and at 390px the tab bar, landing page, Try on
(Pick and Results), the body-shots dialog, the Stylist and the Profile page.

Besides the pixel comparison, every case fails when the page scrolls sideways or
an open dialog doesn't fit the screen with its close button visible, with or
without a baseline.

Baselines: `tests/visual/baseline/`, run output/diffs: `tests/visual/output/`.
