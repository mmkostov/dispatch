---
name: Dispatch
description: Dispatch Desk. A warm paper-and-ink operations UI with one vermilion signal. Ledger, not dashboard.
colors:
  paper: "#f4f0e6"
  paper-raised: "#faf7f0"
  paper-sidebar: "#ece7da"
  ink: "#1d1a14"
  ink-muted: "#6b6455"
  hairline: "#ddd6c4"
  vermilion: "#c63e16"
  paper-dark: "#14120e"
  ink-dark: "#efe9db"
  vermilion-dark: "#ff6b3d"
typography:
  display: "Instrument Serif (titles, big numerals, wordmark)"
  ui: "Hanken Grotesk (everything else)"
  data: "JetBrains Mono (ids, action names, timestamps only)"
rounded:
  default: "6px"
---

# Design System: Dispatch Desk

**Idea:** a ledger on a desk, not a dashboard of cards. Structure comes from ink rules, hairlines and whitespace. Never boxes, shadows or gradients.

All tokens live in `src/index.css`. Always use the semantic tokens (`bg-background`, `text-foreground`, `text-primary`, `border-border`), never raw hex or Tailwind palette colors (no `slate-*`, `blue-*`).

## Rules for every new page

1. **Page header:** `<h1>` then a single `<p>` subtitle. `main h1` is styled globally as the serif display; do not restyle it. Primary action sits top right.
2. **Sections:** use `.atlas-panel` (raised warm paper card `var(--card)` with a uniform hairline border and 6px radius). Inside, separate rows with `divide-y divide-border`. For compact strips or inner cards, use `.desk-card`. Never nest heavy panels.
3. **Section titles:** `text-[0.95rem] font-semibold`. No uppercase eyebrows above headings. Uppercase is only for table column heads (`caption-label`).
4. **Key figures:** inline `<dl>` divided by hairlines (see `Stat` in `routes/_layout/index.tsx`). Big numerals use `.display`. No icon-in-a-tinted-square KPI cards.
5. **Status:** always `StatusPill` (dot + text). Never color alone, never filled pills.
6. **Color:** vermilion (`primary`) is for the primary action, the active nav dot, links on hover, and "needs a human". One primary button per view. Everything else is ink on paper. Success/warn/fail colors appear only as small dots.
7. **Tabs and filters:** underlined text tabs (`border-b-2 border-primary` when active), not segmented pills.
8. **Tables:** no header fill, hairline row dividers, 11px uppercase muted column heads, mono only for ids and timestamps.
9. **Forms:** `Input`/`Select` from `components/ui`, label above, `text-[0.78rem] font-medium`. Prefer inline editing and sections over modals.
10. **Empty states:** one sentence that says what to do next, with the real action. Never "nothing here".
11. **Icons & Navigation:** use `lucide-animated` (triggered via ref on row hover, 15px) **only** in the sidebar navigation and sign-out control; use static `lucide-react` icons elsewhere. Keep icons restrained; never bloat every label or table cell. Add new pages to `NAV_GROUPS` in `AppSidebar.tsx`, `ROUTE_BREADCRUMBS` in `_layout.tsx`, and the `CommandPalette`.

## Motion
150ms ease-out on controls (`var(--ease-out)`), `scale(.97)` on press (`.tactile`), one 260ms `.rise` on route change. Only animate transform/opacity/color. No animation for keyboard actions (the ⌘K palette). Never `transition: all`. Gate hover effects with `@media (hover: hover)`. Respect `prefers-reduced-motion`.

## Don'ts
- No card grids, nested cards, gradient text, glassmorphism, drop shadows, or side-stripe borders.
- No monospace as decoration; no new fonts; no purple/blue gradients.
- No hardcoded colors; no dark-only or light-only styling (check both themes).
