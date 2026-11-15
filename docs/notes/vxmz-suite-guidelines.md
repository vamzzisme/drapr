# VXMZ Product Suite: Brand & Design Guidelines

Welcome to the **A @VXMZ PRODUCT** ecosystem. This document outlines the core aesthetic, behavioral, and structural rules that define our software suite. 

We build tools for users who appreciate meticulous design, blazing-fast performance, and zero bloat. We are vibe coders: we ship fast, we iterate relentlessly, and we obsess over the micro-interactions.

---

## 1. The VXMZ Aesthetic

Our design language is rooted in **premium minimalism**. We borrow heavily from Apple's human interface guidelines but inject a modern, slightly darker, and more opinionated edge.

### Color Palette
- **No sloppy gradients:** Avoid cheap-looking linear gradients (especially purple/pink combinations) unless specifically designed for a subtle glowing effect on a dark background.
- **Dark Mode First:** Deep, soft blacks (`#000000` to `#1c1c1e`) with high-contrast stark white text.
- **Light Mode:** Soft, paper-like whites (`#f5f5f7` to `#ffffff`) with stark black text.
- **Accents:** Use a single, vibrant accent color sparingly (e.g., Apple System Blue `#0a84ff` or `#007aff`) to indicate interactive elements or focus states.

### Typography
- **Primary:** Apple's native fonts (`SF Pro Display`, `SF Pro Text`, `Inter`). Never use generic web fonts like Arial or Times New Roman.
- **Monospace:** `SF Mono` or `JetBrains Mono` for code snippets, paths, and technical data.
- **Hierarchy:** Keep font weights restrained. Use `400` (Regular) for body text and `600` (Semi-bold) or `700` (Bold) for headings. Avoid overly thin or overly thick type.

### UI Components
- **Borders & Shadows:** Use ultra-thin, subtle borders (`rgba(255, 255, 255, 0.08)`) and soft, diffused shadows. No harsh drop shadows.
- **Blur & Glassmorphism:** Use background blurs (`backdrop-filter`) sparingly to create depth, but do not rely on it as a crutch for poor layout.
- **Window Frames:** macOS apps should use frameless windows (`titleBarStyle: 'hiddenInset'`) with custom draggable areas to maximize screen real estate and maintain a premium feel.

---

## 2. The Signature Footer

Consistency is key. Every application, landing page, and CLI tool in the suite must feature the official VXMZ signature.

### Web & App Footer
The footer should be placed at the absolute bottom of the main content area or sidebar, using a muted text color (`var(--text-muted)`).

**Format:**
```html
<div class="vxmz-footer">
    <span class="vxmz-text">A @VXMZ PRODUCT</span>
    <span class="vxmz-version">v1.0.0</span>
</div>
```

**Styling Rules:**
- Font size: `11px` or `12px`
- Letter spacing: `0.05em` (uppercase, slightly tracked out)
- Opacity: `0.5` on idle, transitioning to `0.8` on hover.

---

## 3. The "Vibe Coder" Philosophy

- **Speed over Ceremony:** Don't write 10 abstraction layers when a simple function will do. Ship it, see how it feels, then refactor.
- **Feedback Loops:** Every action should have a reaction. If a user clicks a button, give them a subtle scale down (`transform: scale(0.98)`), a loading spinner, or a crisp sound effect.
- **Zero Configuration:** Apps should "just work" upon opening. Default settings should be aggressive but safe. Hide complex configurations under an "Advanced" tab.
- **Native Feel:** Web apps packaged in Electron must feel native. This means mapping keyboard shortcuts (e.g., `Cmd+W` to close), preventing text selection where not needed, and overriding default browser context menus.

---

*This is a living document. As the VXMZ suite evolves, so too will our vibe.*
