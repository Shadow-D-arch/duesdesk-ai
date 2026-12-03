# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite (JavaScript/JSX) frontend in `client/` and Node.js + Express backend in `server/` (specified by the user for Phase 1, Step 1).

## Users

Indian MSMEs and B2B suppliers — specifically founders, business owners, and finance/operations leads who need to recover overdue B2B payments when supporting paperwork is spread across different channels and formats.

## Product Purpose

DuesDesk AI helps small businesses in India turn scattered payment paperwork into structured, evidence-backed payment recovery. Success in Phase 1, Step 1 means establishing a clean, trustworthy full-stack foundation (Express API health check + React landing page connected via Vite proxy) without implementing later-phase document parsing, AI extraction, or case workflows yet.

## Positioning

"From scattered documents to structured payment recovery." Built specifically around the evidence chain Indian B2B suppliers rely on — reconciling invoices, purchase orders, and delivery receipts, spotting discrepancies or missing proof, and producing evidence-backed recovery reports and follow-up tracking (roadmap capabilities for later phases).

## Operating Context

Indian B2B trade and MSME receivables workflows where invoices, purchase orders, and delivery receipts arrive as separate files across email, messaging, and accounting exports, and teams verify payment readiness on desktop and mobile browsers.

## Capabilities and Constraints

- **Phase 1, Step 1 scope (active):** Polished welcome/landing page with DuesDesk name, tagline, brief product overview, and live backend connection status (`GET /api/health` returning `{"status":"ok","application":"DuesDesk"}`) with loading, connected, and disconnected states.
- **Deferred (strictly out of scope for Step 1):** Document uploads, PDF parsing, OCR, NVIDIA Nemotron extraction, Olostep integration, financial calculations, reconciliation, legal guidance, case management, notifications, and database persistence.
- **Technical constraints:** JavaScript/JSX only (no TypeScript), Windows 11 + PowerShell friendly scripts, Vite `/api` proxy to `http://localhost:5000`, no secrets or API keys in frontend code.

## Brand Commitments

- Name: **DuesDesk** / **DuesDesk AI**
- Tagline: **"From scattered documents to structured payment recovery."**
- Visual direction from brief: Professional B2B SaaS application — trustworthy, calm, modern, restrained colors (no excessive gradients), strong typography and clear hierarchy, responsive on desktop and mobile, accessible contrast, lightweight polished interactions, and no oversized dashboard in Step 1.
- Fresh start: No pre-existing logo, screenshots, or brand assets exist yet.

## Evidence on Hand

- Confirmed product brief, tagline, roadmap overview, and Phase 1 Step 1 scope.
- Live backend health endpoint (`GET /api/health`) verified against the local Express server.
- No customer testimonials, recovery metrics, screenshots, or logos exist yet; future surfaces must never fabricate commercial claims or customer proof.

## Product Principles

1. **Evidence before assertion:** Every recovery claim must trace back to verified documents and real system state — never fabricated placeholders.
2. **Calm clarity over dashboard clutter:** Present status, hierarchy, and next steps plainly for busy founders and finance leads.
3. **Strict phase discipline:** Ship a rock-solid, verifiable foundation first without leaking unbuilt features into the UI.
4. **Accessible across devices:** Readable typography, high contrast, and responsive layouts on both office desktops and mobile phones.

## Accessibility & Inclusion

Accessible contrast (WCAG AA minimum), clear keyboard focus indicators, semantic HTML landmarks, and `prefers-reduced-motion` support for lightweight interactions.
