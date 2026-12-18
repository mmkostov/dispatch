---
name: Dispatch
description: Enterprise AI document intelligence and business process automation control plane — Dispatch Atlas.
colors:
  signal-cobalt: "#2563eb"
  signal-cobalt-bright: "#3b82f6"
  midnight-rail: "#0b1320"
  midnight-rail-deep: "#060a12"
  porcelain-ground: "#f4f6f9"
  maritime-ground: "#080d17"
  surface-white: "#ffffff"
  surface-navy: "#0f172a"
  ink-slate: "#0f172a"
  ink-light: "#f1f5f9"
  ink-muted: "#64748b"
  ink-muted-dark: "#94a3b8"
  hairline-light: "#e2e8f0"
  hairline-dark: "rgba(148, 163, 184, 0.14)"
  signal-emerald: "#059669"
  signal-amber: "#d97706"
  signal-crimson: "#dc2626"
typography:
  page-title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  section-title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  mono-data:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
  caption:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.35
  micro:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.625rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.signal-cobalt}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 14px"
  atlas-panel:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-slate}"
    rounded: "{rounded.lg}"
    padding: "16px"
  nav-rail:
    backgroundColor: "{colors.midnight-rail}"
    textColor: "#cbd5e1"
    width: "248px"
---

# Design System: Dispatch Atlas

## Overview

**Creative North Star: "Dispatch Atlas — Precision Transit Cartography"**

Dispatch Atlas replaces generic monochrome dark templates with an unmistakable enterprise architecture: a **committed Midnight Navy navigation rail** (`#0B1320` light / `#060A12` dark) anchored permanently against a tinted operational workspace (**Porcelain Ground `#F4F6F9`** in light mode; **Deep Maritime Slate `#080D17`** with top-lit **`#0F172A`** elevated panels in dark mode), driven by **Signal Cobalt (`#2563EB` / `#3B82F6`)** and **Geist / Geist Mono** typography.

Its signature move is the **Live Pipeline Transit Schematic** — a horizontal six-station operational rail (`Ingest` → `OCR` → `Classify` → `Validate` → `Workflow` → `External Action`) that turns invisible asynchronous processing into a scannable, living transit diagram, paired with a zero-latency **`⌘K` Command Palette** (`emil-design-eng`: never animate keyboard-initiated palettes).

**Key Characteristics:**
- **Committed Shell Contrast:** A permanently dark Midnight Navy left rail gives immediate spatial grounding in both light and dark modes.
- **Luminous Depth, Never Pitch Black:** Dark surfaces use maritime slate (`#080D17` -> `#0F172A` -> `#162033`) with a 1px top-edge light catch (`inset 0 1px 0 rgba(255,255,255,0.045)`).
- **Signature Pipeline Rail:** Real counts, live stage indicators, and one-click scenario launchers make empty and active workspaces equally alive.
- **Tactile Design Engineering:** Explicit GPU-composited transitions (`150ms cubic-bezier(0.23, 1, 0.32, 1)`), subtle `scale(0.97)` press response, and zero animation on `⌘K` keyboard actions.

## Colors

### Primary & Shell
- **Signal Cobalt** (`#2563EB` light / `#3B82F6` dark): Primary actions, active rail markers, focus rings, selected workflow nodes, and live transit highlights.
- **Midnight Navy Rail** (`#0B1320` light / `#060A12` dark): Dedicated persistent navigation column housing the Dispatch mark, clipped organisation switcher, grouped navigation, and operator identity.

### Surfaces & Ink
- **Workspace Ground** (`#F4F6F9` light / `#080D17` dark): Tinted operational backdrop providing immediate contrast behind `.atlas-panel` work surfaces.
- **Elevated Panel** (`#FFFFFF` light / `#0F172A` dark): Crisp bordered containers with soft physical grounding in light mode and 1px top-edge specular highlight in dark mode.
- **Primary & Muted Ink** (`#0F172A` / `#64748B` light; `#F1F5F9` / `#94A3B8` dark): WCAG AA contrast across every table cell, form input, and status readout.

### Semantic Signals
- **Emerald (`#059669`)**: Processed, approved, completed, production model, Azure Live.
- **Amber (`#D97706`)**: Needs review, awaiting approval, Fixture Mode disclosure.
- **Crimson (`#DC2626`)**: Failed, rejected, destructive confirmation.
- **Sky (`#0EA5E9`)**: Active/running async processing and Power Automate integrations.

## Typography

**UI Face:** `Geist` for sharp geometric legibility across headings, navigation, and dense tables.
**Data Face:** `Geist Mono` with `tabular-nums` for all metrics, latencies, costs, UUIDs, checksums, schema fields, and audit actions.

## Layout & Elevation

- **Fixed 248px Midnight Navy Sidebar** (`overflow-hidden` container with strict truncation on org switcher) + **52px Sticky Command Header** (`⌘K` button, dynamic breadcrumb, live provider indicator, theme toggle) + **Max-1440px Tinted Workspace**.
- **Elevation:** `.atlas-panel` combines a 1px hairline border with a restrained directional shadow (light) or 1px inset top specular highlight (dark).

## Do's and Don'ts

### Do:
- **Do** keep the Midnight Navy rail committed in both light and dark modes with crisp `min-w-0 truncate` controls so nothing ever overflows the rail border.
- **Do** open the `⌘K` command palette instantaneously with `0ms` animation (`emil-design-eng` frequency rule).
- **Do** provide real, actionable 1-click scenario triggers in empty states instead of dead zero-boxes.

### Don't:
- **Don't** fall back to flat pitch-black `#000`/`#111` dark mode or generic purple gradients.
- **Don't** use `transition: all` or slow `>250ms` UI animations on frequent operational controls.
