/**
 * Dev-only contrast guard.
 *
 * Catches the "grey text on grey fill" class of regression: any interactive
 * control whose resting *or* hovered label fails a minimum contrast ratio
 * against the surface it actually sits on. Runs in the browser during dev
 * only and logs actionable warnings — it never mutates the page.
 */

const MIN_RATIO = 3;

function parseColor(value: string): [number, number, number, number] | null {
  const m = value.match(/-?[\d.]+/g);
  if (!m || m.length < 3) return null;
  const nums = m.map(Number);
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0, nums[3] ?? 1];
}

function luminance([r, g, b]: [number, number, number, number]) {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function ratio(fg: string, bg: string) {
  const f = parseColor(fg);
  const b = parseColor(bg);
  if (!f || !b) return null;
  const lf = luminance(f);
  const lb = luminance(b);
  return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
}

/** Walk up until we find a non-transparent background. */
function effectiveBackground(el: Element): string {
  let node: Element | null = el;
  while (node) {
    const bg = getComputedStyle(node).backgroundColor;
    const parsed = parseColor(bg);
    if (parsed && parsed[3] > 0.5) return bg;
    node = node.parentElement;
  }
  return getComputedStyle(document.body).backgroundColor;
}

/** Resolve a custom property to a concrete colour using a throwaway probe. */
function resolveVar(el: Element, expression: string): string {
  const probe = document.createElement("span");
  probe.style.color = expression;
  probe.style.display = "none";
  el.appendChild(probe);
  const out = getComputedStyle(probe).color;
  probe.remove();
  return out;
}

export function auditContrast(root: ParentNode = document) {
  const problems: Array<{ el: Element; state: string; ratio: number }> = [];
  const controls = root.querySelectorAll<HTMLElement>(
    "button, a, [role='button'], .ink-fill",
  );

  controls.forEach((el) => {
    if (!el.offsetParent && el.getClientRects().length === 0) return;
    const styles = getComputedStyle(el);
    const disabled =
      el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";

    const resting = ratio(styles.color, effectiveBackground(el));
    if (resting !== null && resting < MIN_RATIO && !disabled) {
      problems.push({ el, state: "resting", ratio: resting });
    }

    if (el.classList.contains("ink-fill") && !disabled) {
      const fill = resolveVar(el, "var(--ink-fill, var(--color-foreground))");
      const text = resolveVar(el, "var(--ink-fill-text, var(--color-background))");
      const hovered = ratio(text, fill);
      if (hovered !== null && hovered < MIN_RATIO) {
        problems.push({ el, state: "hover (ink fill)", ratio: hovered });
      }
    }
  });

  if (problems.length) {
    /* eslint-disable no-console */
    console.groupCollapsed(
      `%c[contrast-guard] ${problems.length} low-contrast control(s)`,
      "color:#b91c1c",
    );
    problems.forEach((p) =>
      console.warn(
        `${p.state}: ratio ${p.ratio.toFixed(2)} (min ${MIN_RATIO})`,
        p.el,
      ),
    );
    console.groupEnd();
    /* eslint-enable no-console */
  }

  return problems;
}

/** Debounced observer so route changes get re-checked. */
export function startContrastGuard() {
  if (typeof window === "undefined" || !import.meta.env.DEV) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    clearTimeout(timer);
    timer = setTimeout(() => auditContrast(), 600);
  };
  run();
  const observer = new MutationObserver(run);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    clearTimeout(timer);
  };
}
