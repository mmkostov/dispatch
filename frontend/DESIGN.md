---
name: Dispatch
description: Dispatch Desk, a warm paper-and-ink operations UI with a single vermilion signal.
---

# Design System: Dispatch Desk

**Idea:** a ledger on a desk, not a dashboard of cards. Warm paper ground, ink text, one vermilion signal for the thing that needs you. Structure comes from heavy ink rules and hairlines, never boxes or shadows.

## Tokens (see `src/index.css`)
- Paper `#f4f0e6` / Ink `#1d1a14` / Vermilion `#c63e16` (dark: `#14120e` / `#efe9db` / `#ff6b3d`).
- Display: Instrument Serif (page titles, big numerals, wordmark). UI: Hanken Grotesk. Data: JetBrains Mono (ids, actions, timestamps only).
- Radius 6px. Root font-size 16.5px.

## Rules
- Sections use `.atlas-panel`: a 1.5px ink rule on top, hairlines inside. No card boxes, no shadows.
- Status is a dot plus text (`StatusPill`), never color alone.
- Vermilion is for primary actions, the active nav marker, and "needs a human". Nothing else.
- Motion: 150ms ease-out on controls, `scale(.97)` on press, one 260ms rise on route change. No animation on the ⌘K palette.
