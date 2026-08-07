# Visual snapshots

Spacing regressions on the header and the closet tab strip are caught by
`scripts/visual-snapshots.py` (Playwright + Pillow).

```bash
python3 scripts/visual-snapshots.py           # compare with baselines
python3 scripts/visual-snapshots.py --update  # accept new baselines
```

Cases: navbar and closet tabs at 390px (mobile) and 1280px (desktop).
Authenticated cases are skipped automatically when no session is present.
Baselines: `tests/visual/baseline/`, run output/diffs: `tests/visual/output/`.
