(function registerFinancialInvestigation() {
  window.DuesDeskConcepts = window.DuesDeskConcepts || {};

  window.DuesDeskConcepts.financialInvestigation = function mountFinancialInvestigation(stageEl) {
    const { SYNTHETIC_CASE, formatINR, animateValue, attachTiltCards } =
      window.DuesDeskExploration;

    let activeDocId = 'delivery'; // Highlight discrepancy investigation initially
    let holdDiscrepancy = true;

    const events = [
      { id: 'po', day: 'Day 01 · 02 Nov', label: 'Purchase Order Issued', amt: '₹2,00,000', flag: false },
      { id: 'invoice', day: 'Day 05 · 06 Nov', label: 'GST Tax Invoice Billed', amt: '₹2,00,000', flag: false },
      { id: 'delivery', day: 'Day 06 · 07 Nov', label: 'Delivery Receipt (LR-8821)', amt: '₹1,80,000 (-₹20k)', flag: true },
      { id: 'payment', day: 'Day 24 · 25 Nov', label: 'NEFT Partial Payment', amt: '− ₹50,000', flag: false },
    ];

    const root = document.createElement('div');
    root.className = 'c3-world';

    function getTargetClaim() {
      return holdDiscrepancy
        ? SYNTHETIC_CASE.amounts.undisputedDeliveredBalance
        : SYNTHETIC_CASE.amounts.invoiceBalance;
    }

    function render() {
      const doc =
        SYNTHETIC_CASE.documents.find((d) => d.id === activeDocId) ||
        SYNTHETIC_CASE.documents[2];
      const demandVal = getTargetClaim();
      const progressPct = holdDiscrepancy ? 88 : 74;
      const circumference = 2 * Math.PI * 22;
      const dashOffset = circumference * (1 - progressPct / 100);

      root.innerHTML = `
        <div class="c3-shell">
          <header class="c3-masthead">
            <div>
              <span class="c3-kicker">
                CONCEPT 3 · FINANCIAL INVESTIGATION · ${SYNTHETIC_CASE.caseId}
              </span>
              <h1 class="c3-headline">
                ${SYNTHETIC_CASE.buyer} — ₹1,50,000 Balance / ₹20,000 Delivery Variance
              </h1>
              <p class="c3-sub">
                Workflow: Document Intake → Evidence Verification → Financial Reconciliation → Discrepancy Detection → Recovery Preparation
              </p>
            </div>

            <div class="c3-actions">
              <span class="c3-badge">Concept Preview · Synthetic Case</span>
              <button type="button" class="c3-btn c3-btn--navy" data-action="toggle-hold">
                ${
                  holdDiscrepancy
                    ? 'Include ₹20,000 Disputed Gap (Exp. D)'
                    : 'Hold ₹20,000 for Review (₹1,30,000 Undisputed)'
                }
              </button>
            </div>
          </header>

          <div class="c3-grid">
            <aside class="c3-pane c3-timeline" aria-label="Chronological case paper trail">
              <h2 class="c3-pane__title">1. Chronological Trail</h2>
              <p class="c3-pane__sub">Follow paper arrival to spot where billing and POD diverge.</p>
              ${events
                .map(
                  (ev) => `
                <button
                  type="button"
                  class="c3-event ${ev.id === activeDocId ? 'c3-event--active' : ''} ${
                    ev.flag ? 'c3-event--flagged' : ''
                  }"
                  data-focus-doc="${ev.id}"
                >
                  <div class="c3-event__top">
                    <span>${ev.day}</span>
                    <span>${ev.flag ? 'FLAGGED' : 'VERIFIED'}</span>
                  </div>
                  <span class="c3-event__label">${ev.label}</span>
                  <span class="c3-event__amt">${ev.amt}</span>
                </button>
              `
                )
                .join('')}
            </aside>

            <section class="c3-center-stack" aria-label="Connected causal evidence map and paper artifact">
              <div class="c3-graph-card">
                <h2 class="c3-pane__title">2. Connected Evidence Graph</h2>
                <p class="c3-pane__sub">
                  PO and Invoice align at ₹2,00,000; signed Delivery Proof (₹1,80,000) reveals a ₹20,000 shortfall.
                </p>

                <svg class="c3-graph-svg" viewBox="0 0 600 36" fill="none" aria-hidden="true">
                  <path d="M75 26 H225" class="c3-graph-line" />
                  <path d="M225 26 H375" class="c3-graph-line c3-graph-line--fracture" />
                  <path d="M375 26 H525" class="c3-graph-line" />
                  <circle cx="75" cy="26" r="4" fill="#0f766e" />
                  <circle cx="225" cy="26" r="4" fill="#0f766e" />
                  <circle cx="375" cy="26" r="4.5" fill="#b91c1c" />
                  <circle cx="525" cy="26" r="4" fill="#0f766e" />
                </svg>

                <div class="c3-graph-stage">
                  ${SYNTHETIC_CASE.documents
                    .map(
                      (node) => `
                    <button
                      type="button"
                      class="c3-node ${node.id === activeDocId ? 'c3-node--active' : ''} ${
                        node.status === 'flagged' ? 'c3-node--flagged' : ''
                      }"
                      data-focus-doc="${node.id}"
                    >
                      <span class="c3-node__k">${node.shortTitle} · ${node.code}</span>
                      <span class="c3-node__v">${formatINR(node.amount)}</span>
                      <span class="c3-node__flag">${
                        node.status === 'flagged' ? '−₹20,000 vs Inv' : node.qty
                      }</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>
              </div>

              <div class="c3-paper-host" data-tilt>
                <article class="c3-paper-sheet" data-tilt-surface aria-label="Focused artifact inspection">
                  <span class="c3-sheen" data-tilt-sheen aria-hidden="true"></span>
                  <div class="c3-event__top">
                    <span>${doc.code} · ${doc.issuer}</span>
                    <span>${doc.evidenceRef}</span>
                  </div>
                  <h3 class="c3-pane__title" style="margin-top: 6px;">
                    ${doc.title} — ${doc.statusText}
                  </h3>
                  <p class="c3-pane__sub" style="margin-bottom: 10px;">${doc.summary}</p>

                  <table class="c3-diff-table">
                    <thead>
                      <tr>
                        <th>Reconciliation Check</th>
                        <th>Expected (PO/Inv)</th>
                        <th>Observed Evidence</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>PO vs Invoice Value</td>
                        <td class="mono">₹2,00,000</td>
                        <td class="mono">₹2,00,000</td>
                        <td>Matched</td>
                      </tr>
                      <tr class="c3-diff-warn">
                        <td>Delivery Value (LR-8821)</td>
                        <td class="mono">₹2,00,000</td>
                        <td class="mono">₹1,80,000</td>
                        <td>−₹20,000 Review</td>
                      </tr>
                      <tr>
                        <td>Payment Credited</td>
                        <td class="mono">−</td>
                        <td class="mono">₹50,000</td>
                        <td>Verified NEFT</td>
                      </tr>
                    </tbody>
                  </table>
                </article>
              </div>
            </section>

            <aside class="c3-pane c3-right-pane" aria-label="Recovery math and preparation">
              <div>
                <h2 class="c3-pane__title">3. Reconciliation &amp; Action</h2>
                <p class="c3-pane__sub" style="margin-bottom: 10px;">
                  Flat integer-accurate figures with explicit holdback control.
                </p>
              </div>

              <div class="c3-balance-box">
                <div>
                  <span class="c3-balance-box__label">
                    ${holdDiscrepancy ? 'Undisputed Collectible Demand' : 'Full Invoice Open Balance'}
                  </span>
                  <p class="c3-balance-box__val" data-c3-demand>${formatINR(demandVal)}</p>
                </div>

                <svg class="c3-ring-wrap" viewBox="0 0 56 56" aria-hidden="true">
                  <circle cx="28" cy="28" r="22" stroke="rgba(255,255,255,0.18)" stroke-width="5" fill="none" />
                  <circle
                    class="c3-ring-fg"
                    cx="28"
                    cy="28"
                    r="22"
                    stroke="#34d399"
                    stroke-width="5"
                    stroke-linecap="round"
                    fill="none"
                    stroke-dasharray="${circumference.toFixed(1)}"
                    stroke-dashoffset="${dashOffset.toFixed(1)}"
                    transform="rotate(-90 28 28)"
                  />
                  <text x="28" y="32" text-anchor="middle" fill="#ffffff" font-size="11" font-family="JetBrains Mono, monospace">
                    ${progressPct}%
                  </text>
                </svg>
              </div>

              <div class="c3-audit-rows">
                <div class="c3-audit-row">
                  <span>PO Authorized</span>
                  <strong>₹2,00,000</strong>
                </div>
                <div class="c3-audit-row">
                  <span>GST Invoice Total</span>
                  <strong>₹2,00,000</strong>
                </div>
                <div class="c3-audit-row">
                  <span>Delivery Proof (LR-8821)</span>
                  <strong>₹1,80,000</strong>
                </div>
                <div class="c3-audit-row">
                  <span>NEFT Received</span>
                  <strong>− ₹50,000</strong>
                </div>
                <div class="c3-audit-row">
                  <span>Invoice Open Balance</span>
                  <strong>₹1,50,000</strong>
                </div>
                <div class="c3-audit-row" style="color: #b91c1c;">
                  <span>Delivery Discrepancy</span>
                  <strong>₹20,000 (Review)</strong>
                </div>
              </div>

              <div class="c3-prep-card">
                <strong>Recovery Preparation Brief (Mockup)</strong>
                ${
                  holdDiscrepancy
                    ? 'Hold ₹20,000 missing-delivery variance for internal dispatch review; issue polite reminder requesting ₹1,30,000 undisputed balance supported by PO-2026-409 &amp; LR-8821.'
                    : 'Including disputed ₹20,000 raises claim to full ₹1,50,000 open invoice balance; dispatch proof reconciliation strongly advised prior to escalation.'
                }
              </div>
            </aside>
          </div>
        </div>
      `;

      wireHandlers();
    }

    let cleanupTilt = () => {};

    function wireHandlers() {
      cleanupTilt();
      cleanupTilt = attachTiltCards(root, {
        maxDeg: 2.5,
        sheenColor: 'rgba(19, 41, 75, 0.08)',
      });

      root.querySelectorAll('[data-focus-doc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeDocId = btn.getAttribute('data-focus-doc');
          render();
        });
      });

      root.querySelector('[data-action="toggle-hold"]')?.addEventListener('click', () => {
        const prev = getTargetClaim();
        holdDiscrepancy = !holdDiscrepancy;
        const next = getTargetClaim();
        render();
        animateValue(root.querySelector('[data-c3-demand]'), prev, next, 460, '₹');
      });
    }

    stageEl.appendChild(root);
    render();
    animateValue(
      root.querySelector('[data-c3-demand]'),
      40000,
      getTargetClaim(),
      620,
      '₹'
    );

    return () => {
      cleanupTilt();
    };
  };
})();
