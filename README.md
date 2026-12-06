# DuesDesk AI

**Payment-recovery intelligence for Indian micro and small businesses.**
*From scattered documents to structured payment recovery.*

DuesDesk AI helps micro and small suppliers organize B2B receivables evidence — Purchase Orders, GST Invoices, Delivery Challans, Payment Advices, and buyer correspondence — into auditable balances, isolated discrepancies, local follow-up logs, and human-approved recovery packs.

---

## The Problem

Indian MSME suppliers rarely manage overdue receivables in clean ERP tables. Proof lives across PDFs, gate-stamped challans showing short deliveries, bank NEFT/RTGS advices, and unstructured threads. Manual spreadsheets often silently net off disputed shortages or miscompute partial credits, while generic chat tools can hallucinate missing due dates, quote unverified text, or leak sensitive banking identifiers.

DuesDesk separates **untrusted document text** from **deterministic arithmetic** and **human approval**.

---

## What It Does

1. **Upload:** Stage digital PDFs locally (`multer` in-memory upload, `%PDF` magic-byte check, max 6 files / 5 MB each) or inspect pre-seeded synthetic B2B cases and demo PDF packs.
2. **Extract:** Redact PII before calling NVIDIA OpenAI-compatible inference, map fields against a strict Zod schema, and mark empty/absent fields cleanly as `not_present` without fabrication.
3. **Verify:** Check every non-null model quote (`sourceText`) against the **exact redacted text** sent to the model; missing or unverifiable quotes require human review, and due dates are never guessed.
4. **Reconcile:** Visualize the PO → Invoice → Delivery Challan → Payment Proof chain on the **Evidence Intelligence Desk** (or List View), isolating quantity/amount variances for human decision (`Confirm` / `Dispute` / `Ignore`).
5. **Review:** Confirm supplier registration status (`not_confirmed` by default), optionally retrieve verbatim official government guidance via Olostep, select full vs undisputed reminder amounts, and detect stale drafts automatically if balances change.
6. **Report:** Build a deterministic 10-section recovery report (HTML export / print-to-PDF / JSON export) marking unresolved items explicitly as `DRAFT`.
7. **Track:** Record partial payments (integer paise, duplicate-reference & overpayment warnings, `document-verified` vs `user-recorded` origin) and follow-up schedules using local calendar dates (`localDate.js`).

---

## Core Principles

- **AI extracts and explains; deterministic code calculates:** Totals, claimed balances, isolated variances, and undisputed delivered figures are computed exclusively in integer paise by pure functions in [`shared/engines/`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/shared/engines).
- **Evidence before trust:** Every extracted value stays unconfirmed until evidence-checked and human-reviewed; empty fields stay `not_present`, never guessed.
- **Official sources for procedure:** Procedural guidance is fetched on explicit user click from whitelisted `*.gov.in` and `*.nic.in` portals and displayed verbatim alongside retrieval timestamps (`Informational, not legal advice`), with no eligibility assumptions.
- **Human-gated action, zero autonomous dispatch:** Approving a reminder draft logs local readiness only. DuesDesk never sends emails, WhatsApp messages, or legal notices automatically.

---

## Architecture

```mermaid
flowchart LR
  User["User Browser (React + Vite)"] --> UI["Stages & Evidence Desk UI"]
  UI -->|"Case persistence (browser only)"| Store["localStorage (duesdesk.cases.v1)"]
  UI -->|"Exact integer-paise math"| Engines["Shared Engines (calculation / reconciliation / evidenceChecker)"]
  UI -->|"POST /api/documents/extract (PDF bytes)"| Express["Express Backend (server/src)"]
  UI -->|"GET /api/guidance?topics=..."| Express
  Express -->|"PII redaction + text verify"| Nvidia["NVIDIA OpenAI-Compatible API"]
  Express -->|"20s->45s scrape + domain whitelist"| Olostep["Olostep /v1/scrapes (gov.in / nic.in)"]
  Express -.->|"Missing key on demo PDFs"| Fallback["Rule-based fallback (demo)"]
```

---

## Tech Stack

- **Frontend (`client/`):** React 19, Vite 6, React Router 7, Zod 4, Lucide React
- **Backend (`server/`):** Node.js, Express 4, Helmet 8, `express-rate-limit` 8, Multer 2, `pdf-parse` 2, `pdfkit` 0.21, `dotenv` 16, Zod 4
- **Shared Deterministic Core (`shared/`):** Pure ES modules operating strictly in integer paise (`calculationEngine.js`, `reconciliationEngine.js`, `evidenceChecker.js`, `money.js`, `caseStatuses.js`)
- **Testing:** Vitest 5, Supertest 7 (`tests/`, `server/tests/`, `client/src/**/*.test.js`)

---

## Setup (Windows PowerShell)

In Windows PowerShell, use `npm.cmd` (avoids execution-policy restrictions on `npm.ps1`).

### 1. Configure Environment Templates

```powershell
Copy-Item .\server\.env.example .\server\.env
# Optional: create client override file only if needed
Copy-Item .\client\.env.example .\client\.env
```

Edit `server/.env` locally with your own API keys if running live NVIDIA extraction or live Olostep retrieval (never commit `.env`). Missing credentials never crash the server: demo PDFs fall back to the clearly labeled `"Rule-based fallback (demo)"`, and guidance requests return `"unavailable"` with direct official links.

### 2. Install Dependencies & Generate Demo PDFs

```powershell
cd server
npm.cmd install
npm.cmd run demo:pdfs

cd ..\client
npm.cmd install
```

### 3. Run Backend and Frontend

**Terminal 1 (Backend on port `5000`):**

```powershell
cd server
npm.cmd run dev
```

**Terminal 2 (Frontend on port `5173`):**

```powershell
cd client
npm.cmd run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests cleanly to `http://localhost:5000`.

### 4. Run Tests & Production Build

```powershell
# Server unit & mocked pipeline tests (excludes live API smoke tests)
cd server
npm.cmd test

# Client unit & shared engine tests
cd ..\client
npm.cmd test

# Client production bundle
npm.cmd run build
```

---

## Environment Variables

| Scope | Variable | Purpose |
| --- | --- | --- |
| Server (`server/.env`) | `PORT` | Express HTTP port (defaults to `5000`) |
| Server (`server/.env`) | `CLIENT_ORIGIN` | Allowed CORS origin (defaults to `http://localhost:5173`) |
| Server (`server/.env`) | `NODE_ENV` | Runtime mode (`development` or `production`) |
| Server (`server/.env`) | `NVIDIA_API_KEY` | Secret API key for server-side PDF field extraction (optional for local demo fallback) |
| Server (`server/.env`) | `NVIDIA_MODEL` | NVIDIA model identifier used by `documentExtractor.js` |
| Server (`server/.env`) | `NVIDIA_BASE_URL` | Base URL for NVIDIA OpenAI-compatible chat completions API |
| Server (`server/.env`) | `OLOSTEP_API_KEY` | Secret API key for server-side official guidance scraping via Olostep |
| Client (`client/.env`, optional) | `VITE_API_BASE_URL` | Overrides API base path (defaults to `/api`) |
| Client (`client/.env`, optional) | `VITE_USE_MOCK` | Forces browser mock extraction mode when set to `true` (`false` by default) |

Never place `NVIDIA_*` or `OLOSTEP_*` credentials in `client/` files or commit `.env` files.

---

## Demo Walkthrough: Synthetic Case B

Synthetic Case B (`Kaveri Precision Castings · INV-2026-0814`) models a disputed partial delivery:

- **Purchase Order (`PO-2026-409`) & Tax Invoice (`INV-2026-0814`):** `₹2,00,000` (due `2026-11-30`)
- **Verified Partial Payment (`UTR-904821`):** `₹50,000` (`document-verified`)
- **Invoice Balance (Claimed):** **`₹1,50,000`** (`₹2,00,000 - ₹50,000`)
- **Delivery Challan (`LR-8821`, 90 of 100 units accepted):** **`₹20,000` variance under review — isolated and never auto-deducted**
- **Undisputed Delivered Balance (Informational):** **`₹1,30,000`** (`₹1,80,000 - ₹50,000`)

In the **Review** stage:
1. Choose between requesting **`₹1,50,000`** (full invoice balance) or **`₹1,30,000`** (undisputed delivered balance).
2. Recording an additional payment automatically invalidates approved/edited reminder drafts and warns of mismatched rupee figures until you confirm regeneration.
3. Confirm or leave supplier Udyam registration **`Not confirmed`**, then click **Fetch official guidance** to populate **Section 08 (`Procedural Guidance`)** verbatim from `*.gov.in` / `*.nic.in` sources.

See [`DEMO.md`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/DEMO.md) for the step-by-step 2–3 minute presenter script.

---

## Safety and Privacy

- **Redaction before model calls:** `server/src/utils/redaction.js` masks emails, phone numbers, bank account numbers, and IFSC codes with `[REDACTED_*]` tokens before sending extracted text to NVIDIA, while preserving amounts, dates, and invoice/PO/challan/UTR IDs needed for reconciliation.
- **Strict evidence verification:** Every non-null quote returned by the extraction model is checked against the **exact redacted text** sent to the model. Missing quotes are flagged `needs_review` (`evidence_not_found`), page numbers remain `null` (`page unknown`) unless unambiguously identified, and absent fields are tagged `not_present`.
- **Zero server document retention:** Uploaded PDFs are processed in RAM via `multer.memoryStorage()` and are not written to disk on the server; extracted text and API keys are never logged.
- **Browser-local case persistence:** Case records, payment logs, follow-ups, and approved drafts live only in browser `localStorage` (`duesdesk.cases.v1`, backed up prior to v1 → v2 schema migration under `duesdesk.cases.v1.backup`).
- **Domain whitelist & redirect protection:** Guidance scrapes allow `https://` URLs strictly on `*.gov.in` and `*.nic.in`, rejecting non-whitelisted targets and redirects cleanly.
- **Non-advisory boundaries:** All seeded companies, figures, and demo PDFs are synthetic. Calculated figures are for operational tracking only, **not legal advice**, and DuesDesk makes **no assumption of MSME / MSMED Act eligibility** (`Section 08` states `"Applies only if registration is confirmed by you."` whenever unconfirmed).

---

## Testing

### Default Offline Suites (Mocked External APIs)

- **Server (`cd server; npm.cmd test` — `18` tests across `2` files):**
  - [`server/tests/documentExtraction.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/server/tests/documentExtraction.test.js) (`12` tests): health/security headers, demo PDF allow-list & path-traversal rejection, `%PDF` magic bytes & size/count limits, unreadable scan handling, PII redaction vs reference preservation, redacted-text evidence verification, deterministic Indian amount parser, malformed JSON retry, `503` vs labeled demo fallback, concurrency `<= 2`, Case B/C mocked end-to-end flows, `not_present` & hallucinated quote checks.
  - [`server/tests/officialGuidance.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/server/tests/officialGuidance.test.js) (`6` tests): `*.gov.in`/`*.nic.in` domain whitelist, redirect rejection, `45s` timeout + `2s` automatic 1-time retry, `401`/`429`/`500`/malformed JSON handling, `24h` success cache vs `<= 5m` failure cache, missing key resilience, nav-link boilerplate rejection (`no_relevant_passage`), and concurrency `<= 2`.
- **Client & Shared Engines (`cd client; npm.cmd test` — `37` tests across `8` files):**
  - [`tests/calculationEngine.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/tests/calculationEngine.test.js) (`7` tests) & [`tests/reconciliationEngine.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/tests/reconciliationEngine.test.js) (`4` tests) & [`tests/evidenceChecker.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/tests/evidenceChecker.test.js) (`4` tests)
  - [`client/src/utils/localDate.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/client/src/utils/localDate.test.js) (`3` tests, including `01:30 IST` boundary safety)
  - [`client/src/utils/extractionStatus.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/client/src/utils/extractionStatus.test.js) (`4` tests)
  - [`client/src/utils/caseTracking.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/client/src/utils/caseTracking.test.js) (`6` tests)
  - [`client/src/utils/recoveryReport.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/client/src/utils/recoveryReport.test.js) (`8` tests)
  - [`client/src/services/guidanceService.test.js`](file:///c:/Users/killc/OneDrive/Desktop/Hackathon/DUESDESK/client/src/services/guidanceService.test.js) (`1` test)

### Opt-In Live API Smoke Tests

Excluded from default `npm.cmd test`; require live credentials in `server/.env`:

```powershell
# Live NVIDIA inference on generated demo Case B invoice.pdf
cd server
npm.cmd run test:live

# Live Olostep scrape of 1 source (https://odr.msme.gov.in/); prints status, latency, and URL only
npm.cmd run test:live:olostep
```

---

## Honest Limitations

- **Digitally generated PDFs only:** PDF extraction uses text extraction (`pdf-parse`) without OCR or handwriting recognition; image scans/unreadable PDFs flag manual entry.
- **Browser-local persistence only:** All cases live in `localStorage` of the active browser profile unless exported via JSON or printable HTML.
- **External portal availability & latency:** Indian government portals can be slow (`15s–45s+`) or time out; individual sources return `"unavailable"` cleanly without blocking healthy sources.
- **No scheduled notifications:** Follow-up dates and status transitions are tracked in-app only; background cron alerts and automated emails/messages are not implemented.
- **Verbatim guidance only:** Excerpts retrieved through Olostep are deterministic keyword-matched substrings of the scraped page markdown and are not paraphrased or interpreted by an AI model.

---

## Evaluation (Measured on Synthetic Cases)

Measured directly against the deterministic engines, synthetic seed cases (`Case A`, `Case B`, `Case C`), and synthetic demo PDFs (`demo-documents/` under deterministic rule-based demo mode) verified in our test suite:

| Synthetic Case | Docs | Seeded / Present Fields | Evidence-Verified / Clean | Flagged (`Needs review`) | Computed Claimed Balance (Expected) | Discrepancy Isolated (Expected) | Undisputed Delivered (Expected) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Case A** (Clean Match) | `3` | `3` | `3` | `0` | `₹1,00,000` (`₹1,00,000`) | `₹0` (`₹0`) | `₹1,00,000` (`₹1,00,000`) |
| **Case B** (Short Delivery) | `5` | `4` | `3` | `1` | `₹1,50,000` (`₹1,50,000`) | `₹20,000` (`₹20,000`) | `₹1,30,000` (`₹1,30,000`) |
| **Case C** (Incomplete Evidence) | `2` | `3` | `1` | `2` | `₹1,45,000` (`₹1,45,000`) | `₹0` (`₹0`, 2 missing gaps) | `Not established` (`Not established`) |

On the generated PDF ingestion packs (`server/scripts/generateDemoPdfs.js`) evaluated via the rule-based demo extractor:
- **Demo Case B (`4` PDFs):** `8` present fields extracted (`9` empty slots cleanly marked `not_present`), `8` evidence-verified against redacted PDF text, `2` flagged for human review, `0` missing required checks; reconciled balances matched Case B expectations (`₹1,50,000` claimed / `₹20,000` variance / `₹1,30,000` undisputed).
- **Demo Case C (`1` PDF):** `2` present fields extracted (`2` `not_present`), `2` evidence-verified, `1` flagged for human review, `1` missing required check (`Due date missing: needs review, never guessed`), withholding undisputed balance safely (`null`).
- **Live Olostep smoke (`npm.cmd run test:live:olostep`):** `https://odr.msme.gov.in/` returned `status: 'live'` in `15,799 ms`.
