# DuesDesk AI — 2–3 Minute Live Demo Script (Synthetic Case B)

## Before You Start
1. Ensure the backend (`cd server; npm.cmd run dev`) and frontend (`cd client; npm.cmd run dev`) are running.
2. Open `http://localhost:5173/` in a clean browser window.
3. Verify the header pill shows **API Connected**.

---

## Minute 0:00 – 0:30 | Context & Home Dashboard
- **Click:** Point to the Home dashboard and Pending Actions queue, then open **Case B — `Kaveri Precision Castings · INV-2026-0814`**.
- **Say:** *"MSME suppliers lose weeks reconciling scattered POs, invoices, gate-stamped challans, and bank advices. DuesDesk keeps AI strictly on structured extraction while deterministic integer-paise engines compute balances and humans approve every action."*
- **Numbers on screen:** Claimed invoice balance **`₹1,50,000`**, discrepancy under review **`₹20,000`**, undisputed delivered balance **`₹1,30,000`**.

---

## Minute 0:30 – 1:15 | Evidence Intelligence Desk & Discrepancy Isolation
- **Click:** On **Desk View**, click the glowing amber **`Delivery Challan / POD (LR-8821)`** node (`₹1,80,000`).
- **Point out:**
  - The Right-hand **Document Inspector** shows exact **Discrepancy Evidence Quotes**: `INV-2026-0814.pdf` (`₹2,00,000.00`) vs `LR-8821-GateStamp.jpg` (`"90 received, 10 units pending verification"` / 10-unit shortage).
  - The **Amounts Breakdown** / trio policy strip shows why the **`₹20,000`** variance is isolated and **never auto-deducted** from the **`₹1,50,000`** claimed balance.
- **Click (optional quick tour):** Switch briefly to **Extract / Validate** (`Stage 2 / 3`) to show verified vs `Needs review` vs collapsed `Not in this document` fields, then open **Review (`Stage 5`)**.

---

## Minute 1:15 – 2:10 | Review Stage: Payment Math, Stale Draft Guard & Local Tracking
- **Click:** Inside **10. Human-Approved Payment Reminder Draft**, select **`Undisputed delivered balance ₹1,30,000`** or **`Full invoice balance ₹1,50,000`**, and click **Approve draft**.
  - Notice the badge flips to **`Approved by you (not sent)`** with local timestamp. Nothing is sent automatically.
- **Click:** In **Record Payment & Recalculate** on the right, enter a `₹25,000` NEFT credit (e.g., ref `UTR-905100`, today's local date) and submit.
- **Point out:**
  - Claimed balance updates deterministically from **`₹1,50,000` → `₹1,25,000`** (and undisputed from **`₹1,30,000` → `₹1,05,000`**).
  - Because the draft was approved, DuesDesk automatically reverts approval back to **`Draft`**, preserves your draft text, logs `"Draft invalidated: balances changed"` on the **Activity Timeline**, and displays both the stale-balance warning and the mismatched-rupee warning until you confirm **Regenerate from current figures**.

---

## Minute 2:10 – 2:55 | Non-Advisory Official Procedural Guidance & 10-Section Report
- **Scroll to Section `08. Procedural Guidance`** in the 10-Section Recovery Report, then to **Supplier MSME / Udyam Registration Status** and the **Procedural guidance** card below it.
- **Say:** *"DuesDesk never invents legal requirements or assumes statutory MSME eligibility."*
- **Show:** While registration is `Not confirmed`, Section `08` states **`Applies only if registration is confirmed by you.`** and no external request runs automatically on page load.
- **Click:** Click **Fetch official guidance**.
  - Point out live progress (**`"Fetching 1 of 4..."`**, etc. with note `"Official portals can be slow (up to ~45s per source)"`) calling the server-side Olostep integration restricted strictly to `https://*.gov.in` and `*.nic.in`.
  - Show how retrieved excerpts (`https://odr.msme.gov.in/` verbatim prose) display alongside `"Informational, not legal advice"` and local retrieval timestamps, while timed-out or non-matching portals cleanly show direct official verification links instead of guessed text.
- **Wrap up:** Switch to **Export HTML** / **Print / Save as PDF** / **Export JSON** to show the complete offline audit pack.
