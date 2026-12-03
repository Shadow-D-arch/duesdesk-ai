---
version: 1
slug: "client-src-app-jsx"
primary_target: "client/src/App.jsx"
related_targets: ["client/index.html"]
---

# Surface Brief: DuesDesk Welcome & System Readiness Page

- **Scope:** `client/index.html`, `client/src/App.jsx`, `client/src/components/*`, `client/src/styles/*`
- **Visitor Mode:** Persuade (code-led, per `.impeccable/config.json`)
- **Primary Audience:** Indian MSME founders and finance/operations leads evaluating DuesDesk AI at Phase 1 foundation stage.
- **Visitor Job & Action:** Understand what DuesDesk AI solves, inspect the planned document-to-recovery workflow at a glance, and verify live frontend-to-backend connectivity via `/api/health` (with manual re-check action and clear loading, connected, and disconnected states).

## Direction contract

- **THESIS:** DuesDesk replaces scattered payment-chasing noise with a calm, paper-crisp treasury workbench; instead of an oversized dashboard or glowing AI gradient hero, the first viewport pairs plain-spoken B2B positioning with a live, inspectable backend health check.
- **OWN-WORLD:** Warm stone canvas (`#F7F6F2`), crisp white paper surfaces (`#FFFFFF`), deep slate-pine ink (`#111C1A`), muted slate secondary (`#4A5855`), restrained deep teal accent (`#0F766E`), honest status tones (emerald `#15803D`, amber `#B45309`, crimson `#B91C1C`), 1px structural hairlines, `Host Grotesk` display/body typography paired with `JetBrains Mono` exclusively for API endpoints and live system payloads.
- **STORY:** A visitor immediately reads DuesDesk AI's name, tagline ("From scattered documents to structured payment recovery."), and Indian MSME focus; checks real-time connection status to the Express server (`/api/health`); and reviews the clear three-step product scope without fake metrics or unbuilt upload/AI controls.
- **FIRST VIEWPORT:** Single-row top header (`header.site-header`) with the DuesDesk geometric mark and live connection pill; below it, an asymmetric two-column hero (`max-width: 1120px`, equal left/right edges): left column carries the `h1`, tagline, concise product description, and primary action button ("Check server status"); right column houses the compact `BackendStatusCard` showing loading, connected (`200 OK`, JSON payload), or disconnected recovery instructions.
- **FORM:** Candidate 6 (MSME Trade Desk & Treasury Workbench), position 6 of 7 grounded directions, `seed:ff4bb174619cfa88` (degraded roll, no network challengers).
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
