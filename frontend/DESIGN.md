---
name: Dispatch
description: Enterprise AI document intelligence and business process automation control plane.
colors:
  teal-slate: "oklch(0.5982 0.10687 182.4689)"
  teal-slate-dark: "oklch(0.65 0.10687 182.4689)"
  canvas-light: "oklch(1 0 0)"
  canvas-dark: "oklch(0.145 0 0)"
  surface-subtle-light: "oklch(0.985 0 0)"
  surface-subtle-dark: "oklch(0.205 0 0)"
  surface-muted-light: "oklch(0.97 0 0)"
  surface-muted-dark: "oklch(0.269 0 0)"
  ink-primary-light: "oklch(0.145 0 0)"
  ink-primary-dark: "oklch(0.985 0 0)"
  ink-muted-light: "oklch(0.556 0 0)"
  ink-muted-dark: "oklch(0.708 0 0)"
  hairline-light: "oklch(0.922 0 0)"
  hairline-dark: "oklch(1 0 0 / 10%)"
  signal-destructive: "oklch(0.577 0.245 27.325)"
  signal-destructive-dark: "oklch(0.704 0.191 22.216)"
  signal-emerald: "#047857"
  signal-amber: "#b45309"
  signal-violet-reconcile: "#7e22ce"
typography:
  page-title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  section-title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
  mono-data:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.teal-slate}"
    textColor: "{colors.surface-subtle-light}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-outline:
    backgroundColor: "{colors.canvas-light}"
    textColor: "{colors.ink-primary-light}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-destructive:
    backgroundColor: "{colors.signal-destructive}"
    textColor: "{colors.canvas-light}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  input-field:
    backgroundColor: "{colors.canvas-light}"
    textColor: "{colors.ink-primary-light}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "4px 12px"
  card-panel:
    backgroundColor: "{colors.canvas-light}"
    textColor: "{colors.ink-primary-light}"
    rounded: "{rounded.lg}"
    padding: "16px"
  status-badge:
    backgroundColor: "{colors.surface-muted-light}"
    textColor: "{colors.ink-primary-light}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  workflow-node:
    backgroundColor: "{colors.canvas-light}"
    textColor: "{colors.ink-primary-light}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
---

# Design System: Dispatch

## Overview

**Creative North Star: "The Operations Ledger"**

Dispatch is built as a calm, high-precision operational instrument—closer to a modern financial ledger or flight-control console than a marketing dashboard. Operators spend hours scanning document tables, verifying extracted amounts against source snippets, and auditing workflow traces; every visual decision exists to reduce cognitive load, sharpen hierarchy, and keep real system state unmistakable.

The aesthetic rejects generic AI-product clichés: no purple-to-blue hero gradients, no glowing glassmorphism, no decorative charts, and no cluttered multi-shadow card stacks. Instead, Dispatch relies on neutral achromatic surfaces, crisp 1px hairline borders, compact tabular density, and a single restrained teal-slate primary accent reserved for decisive actions and active focus.

**Key Characteristics:**
- **Achromatic precision:** Pure neutral light and dark canvases let document evidence, status semantics, and DAG connections carry all visual weight.
- **Hairline architecture:** 1px borders (`--border`) and subtle tonal surface shifts replace heavy drop shadows.
- **Compact operational density:** Tight 32px (`h-8`) controls, 12px–13px data rows, and structured split-pane inspectors fit real enterprise work without scroll fatigue.
- **Semantic honesty:** Color communicates state (emerald for completed/live, amber for pending/fixture, red for failed/destructive) and never decorates.

## Colors

An achromatic neutral foundation in OKLCH paired with one restrained teal-slate brand accent and strict semantic status tones.

### Primary
- **Teal Slate** (`oklch(0.5982 0.10687 182.4689)` light / `oklch(0.65 0.10687 182.4689)` dark): Primary CTAs (`Submit Document`, `Publish Version`, `Approve & Resume`), active navigation indicators, selected workflow node rings, and primary links.

### Neutral
- **Canvas** (`oklch(1 0 0)` light / `oklch(0.145 0 0)` dark): Top header bar, cards, inputs, and modal surfaces.
- **Subtle Surface** (`oklch(0.985 0 0)` light / `oklch(0.205 0 0)` dark): Persistent left sidebar (`--sidebar`) and recessed workspace backdrop (`bg-muted/20`).
- **Muted Surface** (`oklch(0.97 0 0)` light / `oklch(0.269 0 0)` dark): Secondary buttons, table hover fills, code/evidence blocks, and neutral badges.
- **Primary Ink** (`oklch(0.145 0 0)` light / `oklch(0.985 0 0)` dark): Headings, table cell primary text, and form values.
- **Muted Ink** (`oklch(0.556 0 0)` light / `oklch(0.708 0 0)` dark): Subtitles, timestamps, column headers, and secondary metadata.
- **Hairline Border** (`oklch(0.922 0 0)` light / `oklch(1 0 0 / 10%)` dark): Structural 1px dividers across cards, tables, sidebar, header, and inputs.

### Semantic Signals
- **Signal Destructive** (`oklch(0.577 0.245 27.325)` light / `oklch(0.704 0.191 22.216)` dark): `failed`, `rejected`, delete/cancel actions, and validation errors.
- **Signal Emerald** (`#047857` / Tailwind `emerald-500/10` tint): `processed`, `approved`, `completed`, `Azure Live` mode, and vaulted secret indicators.
- **Signal Amber** (`#b45309` / Tailwind `amber-500/10` tint): `needs_review`, `awaiting_approval`, `pending`, validation warnings, and the `Fixture Mode` disclosure badge.
- **Signal Reconciliation** (`#7e22ce` / Tailwind `purple-500/10` tint): Reserved exclusively for `awaiting_reconciliation` execution states—never used for decorative backgrounds or gradients.

### Named Rules
**The One Accent Rule.** Teal Slate is the only non-semantic chromatic accent in the shell; never introduce purple, pink, or multi-stop gradients on headers, buttons, or cards.

**The Semantic Restraint Rule.** Status colors appear only on status badges, workflow node left-border accents, validation banners, and chart series—never as full-card fills.

## Typography

**UI Sans:** System sans-serif stack (`system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`) for instant zero-layout-shift legibility at compact operational sizes.
**Data Mono:** System monospace stack (`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`) for UUIDs, SHA-256 checksums, schema field keys, versions (`v1`, `v2`), latency/cost metrics, JSON payloads, and audit actions.

### Hierarchy
- **Page Title** (600, `1.25rem` / 20px, line-height 1.3, tracking `-0.02em`): Top-of-view section heading paired with a single-line muted subtitle (`12px`).
- **Section Title** (600, `0.875rem` / 14px, line-height 1.4): Card and panel headers.
- **KPI Metric** (600, `1.25rem` / 20px, tabular numerals): Overview dashboard figures—compact, scannable, never oversized vanity billboards.
- **Body & Table Cell** (400, `0.8125rem` / 13px or `0.75rem` / 12px, line-height 1.5): Dense operational tables, form controls, and descriptions.
- **Label & Overline** (500, `0.6875rem`–`0.75rem` / 11px–12px): Form labels, table headers, and uppercase sidebar group labels (`tracking-wider`).
- **Mono Data** (400, `0.6875rem`–`0.75rem` / 11px–12px): Machine identifiers, evidence snippets, and structured JSON.

### Named Rules
**The Mono-for-Truth Rule.** Every identifier, version tag, checksum, schema key, cost figure, and audit action renders in monospace so human prose and machine state separate at a glance.

## Layout

- **Application Shell:** Collapsible fixed left sidebar (`SidebarProvider`) + sticky top control bar (`52px` / `h-13`, `backdrop-blur`, 1px bottom hairline) + recessed workspace (`bg-muted/20`, `20px`–`24px` padding, `max-w-[1440px]` centered container).
- **Grid Patterns:**
  - Overview KPI strip: 4-column responsive grid (`sm:grid-cols-2 lg:grid-cols-4`, `14px` gap).
  - Master-detail & split workspaces (Document Detail, Document Types, Executions, Evaluation): 12-column CSS grid (`lg:grid-cols-12`, `16px` gap) splitting list/canvas from inspector without modal hopping.
  - Visual Workflow Editor: 3-column 12-col layout (`2` Node Palette · `7` React Flow Canvas at `540px` height · `3` Node Inspector & Dry-Run Tester).
- **Spacing Rhythm:** Base `4px` unit; tight `8px`–`12px` inside dense inspectors and tables, `16px` between sibling cards, `20px` vertical stack rhythm (`space-y-5`) between page sections.

## Elevation & Depth

**Philosophy: Flat tonal surfaces + 1px hairline borders.** Hierarchy comes from surface contrast (`bg-muted/20` backdrop -> `bg-card` panel -> `bg-muted/40` recessed code/evidence block) and crisp 1px borders rather than drop shadows.

**Shadow Vocabulary:**
- **Structural flat** (`none`): Default for workspace panels, tables, and sidebar.
- **Subtle control lift** (`0 1px 2px 0 rgb(0 0 0 / 0.05)`): Applied sparingly to outline buttons, inputs, and React Flow workflow nodes so interactive affordances separate cleanly from the canvas.
- **Floating overlay** (`0 8px 24px -4px rgb(0 0 0 / 0.12)`): Reserved strictly for modal dialogs, dropdown menus, and select popovers.

### Named Rules
**The Zero-Card-Clutter Rule.** Never nest bordered cards inside bordered cards more than one level deep; use hairline dividers (`divide-y`) and recessed muted blocks (`bg-muted/40`) for sub-items.

## Shapes

- **Base Radius (`--radius: 0.625rem` / 10px):** Computes a tight, architectural corner scale:
  - Controls, inputs, buttons, workflow nodes: `6px` (`rounded-md`).
  - Panels and cards: `10px`–`12px` (`rounded-lg` / `rounded-xl`).
  - Status badges: full pill (`9999px`) for instant visual contrast against rectangular buttons and inputs.
- **Workflow Node Accent:** All 10 React Flow nodes share identical rectangular geometry (`min-w-[190px]`, `6px` radius, 1px hairline border) differentiated by a `4px` left semantic border (`border-l-4`) and crisp 14px Lucide icon.

## Components

### Primary Button
Decisive action trigger—compact, high-contrast, never bloated.
- **Anatomy:** `32px` (`sm`) or `36px` (`default`) height, `6px` radius, Teal Slate fill (`--primary`), off-white ink (`--primary-foreground`), `0 12px` horizontal padding, `12px`–`14px` medium weight.
- **States:** Hover darkens to 90% opacity (`bg-primary/90`); focus-visible shows a `3px` `--ring/50` ring; disabled drops to 50% opacity with `pointer-events-none`.

### Outline & Secondary Buttons
Quiet supporting actions (`Refresh`, `Save Draft`, `Test Connection`) that keep primary CTAs unmistakable.
- **Anatomy:** `32px` height, `6px` radius, `1px solid --border`, Canvas background, Primary Ink text.
- **States:** Hover shifts to `--accent` tonal fill; focus-visible shows `3px` `--ring/50` ring.

### Status Badge
Color-coded pill that always pairs a semantic tint with explicit human-readable text.
- **Anatomy:** Full pill (`9999px`), `1px` translucent semantic border (30% opacity), 10% tint background, `11px` medium capitalized text, `2px 8px` padding.
- **Variants:** Neutral outline, Emerald (`processed`/`approved`/`completed`), Amber (`needs_review`/`awaiting_approval`/`pending`/`Fixture Mode`), Red (`failed`/`rejected`), Purple (`awaiting_reconciliation`).

### Data Table
High-density operational ledger for Inbox, Executions, Model Registry, and Audit Logs.
- **Anatomy:** Full-width borderless inside a 1px card container, `12px` muted headers, compact `10px` vertical row padding (`py-2.5`), subtle `bg-muted/40` hover highlight, monospace for IDs/versions/metrics.

### Input & Select Control
Compact form primitives sized to match 32px action buttons in dense filter bars and inspectors.
- **Anatomy:** `32px` (`h-8`) in dense toolbars/inspectors or `36px` (`h-9`) in auth forms, `6px` radius, `1px solid --input`, transparent/canvas background.
- **States:** Focus-visible shows `--ring` border + `3px` `--ring/50` halo; invalid shows `--destructive` border + `20%` ring.

### Signature Component: Workflow DAG Node
Compact, scannable execution step on the React Flow canvas.
- **Anatomy:** `min-w-[190px]`, `6px` radius, `1px solid --border`, `4px` left color accent by node category (`blue` trigger, `amber` condition, `orange` approval, `sky` Power Automate, `emerald` end/DB), uppercase `10px` category label above `12px` bold node title, explicit labeled bottom handles (`true`/`false` for conditions, `approved`/`rejected` for approvals).
- **States:** Selected state applies `ring-2 ring-primary` without shifting layout.

### Navigation Sidebar
Persistent workspace rail with Tenant Switcher and 10 flat platform routes.
- **Anatomy:** `--sidebar` tonal surface, 1px right hairline, top Dispatch mark + organisation `<Select>`, 10 single-level icon+label items, bottom user identity + sign-out button.

## Do's and Don'ts

### Do:
- **Do** use Teal Slate (`oklch(0.5982 0.10687 182.4689)`) sparingly for primary actions, active nav items, and selection rings.
- **Do** render IDs, versions, checksums, schema field names, costs, and audit actions in monospace (`font-mono`).
- **Do** keep toolbar controls and inspector inputs compact (`32px` / `h-8`) and aligned on a single baseline.
- **Do** pair every status color with explicit text labels so state is legible without relying on color alone.
- **Do** surface `Fixture Mode` visibly in the header whenever `provider_mode === "fixture"`.
- **Do** test both light and dark modes using semantic CSS variables (`--background`, `--card`, `--border`, `--muted-foreground`) rather than hardcoded light-only hex values.

### Don't:
- **Don't** use purple-to-blue gradients, neon glows, glassmorphism, or decorative illustrations anywhere in the control plane.
- **Don't** stack heavy drop shadows on cards or nest bordered cards inside bordered cards.
- **Don't** display fake KPI numbers, placeholder charts, or non-functional UI buttons.
- **Don't** invent marketing copy or celebratory banners inside operational workflows; keep UX copy concise and factual.
- **Don't** hide validation errors, retry counts, or reconciliation states behind generic "Something went wrong" messages.
