# SVG Architecture — DuesDesk AI Evidence Intelligence Desk

## Coordinate Systems & Responsive Alignment
- **Desk Backdrop (`desk-background.svg`):** Uses `viewBox="0 0 1200 720"` with `preserveAspectRatio="xMidYMid slice"` so Layers 1–3 scale edge-to-edge on any desktop or tablet surface without distorting the `32×32` investigation grid pattern.
- **Live Evidence Network (`EvidenceConnections.jsx` + `evidence-network.svg`):** Uses a dynamic pixel-matched coordinate system synchronized to the rendered `.evidence-board__canvas` dimensions via `ResizeObserver` and `useEffect`. Each document node (`EvidenceDocument.jsx`) reports its exact bounding box (`left`, `top`, `width`, `height`) relative to the board container, setting `<svg viewBox="0 0 {boardWidth} {boardHeight}">` dynamically so orthogonal SVG connectors always originate and terminate flush on actual card borders—even across resizes, selection changes, or opening stage shifts.
- **Transformation Conduit (`holographic-panels.svg`):** Uses `viewBox="0 0 960 96"` for the top `UPLOAD → EXTRACT → VALIDATE → RECONCILE → REVIEW` emerald stream behind interactive stage pills.
- **Modular Symbols & Effects (`document-symbols.svg`, `interaction-effects.svg`):** Supply semantic non-color verification icons (`verified`, `review`, `partial`, `context`), subtle dot paper grain pattern (`dd-paper-grain`), and Reference-1-inspired concentric amber selection halos (`dd-amber-halo`).

## Visual Layers (Bottom to Top)
1. **Layer 1 — Dark Tabletop Substrate:** Deep charcoal-emerald gradient (`#050809` -> `#081513`).
2. **Layer 2 — Peripheral Atmospheric Illumination:** Bounded radial emerald centerpiece falloff + subtle warm amber highlight near exception zone + outer vignette.
3. **Layer 3 — Investigation Grid & Technical Markings:** `32px` minor / `160px` major teal grid pattern and `L`-shaped corner calibration brackets.
4. **Layer 4 — Evidence Connection Paths:** Orthogonal rounded SVG paths rendered by `EvidenceConnections.jsx` linking `PO → Invoice` (verified emerald), `Invoice ↔ Delivery Challan` (amber/crimson dashed discrepancy), `Delivery Challan → Buyer Correspondence` (teal supporting context), and `Payment Proof → Invoice` (emerald partial settlement).
5. **Layer 5 — Relationship Nodes, Travelling Pulses & Scanning Effects:** Animated light pulses (`animateMotion` or CSS dash offsets, disabled gracefully under `prefers-reduced-motion`) + clickable midpoint relationship chips (`PO ↔ Invoice`, `LR ↔ Email`, etc.).
6. **Layer 6 — Interactive Document Surfaces:** High-contrast HTML/CSS physical bond paper cards layered cleanly over the SVG network for sharp `tabular-nums` legibility, screen-reader accessibility, and real button focus rings.
7. **Layer 7 — Selection & Discrepancy Illumination:** Active Amber Glass border, subtle outer halo glow, and `interaction-effects.svg` spotlight/ripple layer on selected or review-required documents (`Delivery Challan LR-8821`).
8. **Layer 8 — Contextual Labels & Analytical Surfaces:** Translucent `EvidenceInspector`, flat deterministic `ReconciliationPanel`, and human-gated `ApprovalPanel` + Reminder Draft preview.
