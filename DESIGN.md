---
name: DuesDesk AI
description: From scattered documents to structured payment recovery.
colors:
  bg-canvas: "#f7f6f2"
  bg-surface: "#ffffff"
  bg-surface-subtle: "#efede6"
  bg-code: "#f3f1ea"
  ink-primary: "#111c1a"
  ink-secondary: "#43524f"
  ink-muted: "#5d6c68"
  accent: "#0f766e"
  accent-hover: "#0c625b"
  accent-active: "#094e48"
  status-ok: "#15803d"
  status-ok-bg: "#edf7f0"
  status-loading: "#9a5b08"
  status-loading-bg: "#fdf6e9"
  status-error: "#b91c1c"
  status-error-bg: "#fef2f2"
typography:
  display:
    fontFamily: "Host Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "clamp(2.125rem, 4.2vw, 3.35rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.032em"
  body:
    fontFamily: "Host Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 500
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  pill: "999px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.bg-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    padding: "0 20px"
    height: "44px"
  status-card:
    backgroundColor: "{colors.bg-surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
---

## Overview

DuesDesk AI uses a calm, ledger-inspired B2B workspace palette built around warm stone paper (`#F7F6F2`), crisp white cards (`#FFFFFF`), deep slate-pine ink (`#111C1A`), and a single restrained teal operational accent (`#0F766E`).

## Colors

- **Grounds:** `#F7F6F2` page canvas, `#FFFFFF` elevated surfaces, `#EFEDE6` subtle hover fill, `#F3F1EA` code/payload readouts.
- **Ink & Borders:** `#111C1A` primary text, `#43524F` secondary body text, `#5D6C68` muted metadata, `1px` hairlines (`rgba(17, 28, 26, 0.11)` subtle, `0.22` strong).
- **Accent & Semantic States:** `#0F766E` primary actions and tagline; emerald (`#15803D` on `#EDF7F0`), amber (`#9A5B08` on `#FDF6E9`), and crimson (`#B91C1C` on `#FEF2F2`) reserved strictly for live connection status.

## Typography

- **Primary UI & Display:** `Host Grotesk` (`400`, `500`, `600`) with tight display tracking (`-0.032em` on `h1`) and `1.6` body line height.
- **Technical Data:** `JetBrains Mono` with `tabular-nums` reserved exclusively for API endpoints (`GET /api/health`), HTTP status codes, and JSON payloads.

## Layout

- Centered `.container` (`max-width: 1120px`, horizontal gutter `clamp(20px, 4vw, 48px)`) keeps header, hero, workflow overview, and footer aligned to equal left and right edges.
- Hero uses an asymmetric `1.15fr / 0.85fr` two-column grid on desktop and stacks cleanly to a single column at `900px` and below.

## Elevation & Depth

- Primary separation relies on `1px` structural hairlines and surface contrast (`#FFFFFF` over `#F7F6F2`).
- Cards use a soft offset shadow (`0 1px 2px rgba(17, 28, 26, 0.04), 0 8px 24px -12px rgba(17, 28, 26, 0.08)`).

## Shapes

- Radii: `6px` buttons and icon wells, `10px` nested payload blocks, `14px` primary status card, `999px` status pills.

## Components

- **Buttons:** `44px` minimum height, `150ms cubic-bezier(0.23, 1, 0.32, 1)` press feedback (`scale(0.97)` on `:active`), hover states gated to `(hover: hover) and (pointer: fine)`, and `prefers-reduced-motion` fallbacks.
- **Status Card & Badges:** Consistent `1.5px–1.75px` stroke inline SVGs paired with live-region announcements (`aria-live="polite"`).

## Do's and Don'ts

- **Do:** Keep headings direct without decorative eyebrows/kickers; reserve monospace strictly for endpoints and payloads; keep buttons above the fold on both desktop and mobile.
- **Don't:** Add gradient text, side accent border bars, unbuilt upload/AI controls, or fabricated recovery metrics.
