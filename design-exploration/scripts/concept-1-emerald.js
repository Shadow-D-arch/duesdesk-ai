(function registerEmeraldEvidence() {
  window.DuesDeskConcepts = window.DuesDeskConcepts || {};

  window.DuesDeskConcepts.emeraldEvidence = function mountEmeraldEvidence(stageEl) {
    const { SYNTHETIC_CASE, formatINR, animateValue, attachTiltCards } =
      window.DuesDeskExploration;

    let activeDocId = 'invoice';
    let simulatedExtraPayment = 0;
    let compareOpen = false;

    const root = document.createElement('div');
    root.className = 'c1-world';

    function getBalance() {
      return Math.max(SYNTHETIC_CASE.amounts.invoiceBalance - simulatedExtraPayment, 0);
    }

    function getPaid() {
      return SYNTHETIC_CASE.amounts.payment + simulatedExtraPayment;
    }

    function render() {
      const doc =
        SYNTHETIC_CASE.documents.find((d) => d.id === activeDocId) ||
        SYNTHETIC_CASE.documents[0];
      const balance = getBalance();
      const paid = getPaid();
      const paidPct = Math.round((paid / SYNTHETIC_CASE.amounts.invoice) * 100);
      const discPct = Math.round(
        (SYNTHETIC_CASE.amounts.deliveryDiscrepancy / SYNTHETIC_CASE.amounts.invoice) * 100
      );

      root.innerHTML = `
        <div class="c1-backdrop-glyphs" aria-hidden="true">
          <span class="c1-glyph c1-glyph--1">₹</span>
          <span class="c1-glyph c1-glyph--2">§</span>
        </div>

        <div class="c1-shell">
          <header class="c1-header">
            <div class="c1-brand">
              <div class="c1-brand-seal" aria-hidden="true">₹</div>
              <div>
                <div class="c1-brand-title">DuesDesk · Emerald Evidence</div>
                <div class="c1-brand-sub">
                  Concept 1 (Reference A): Layered Archival Folios &amp; Gold Alignment Threads
                </div>
              </div>
            </div>

            <div class="c1-header-meta">
              <span class="c1-concept-pill">Concept Study · Synthetic Case Data</span>
              <button type="button" class="c1-btn c1-btn--gold" data-action="toggle-sim">
                ${
                  simulatedExtraPayment > 0
                    ? 'Reset to ₹50,000 Paid'
                    : 'Simulate +₹30,000 Receipt (Exp. D)'
                }
              </button>
            </div>
          </header>

          <section class="c1-stages" aria-label="Five-stage recovery readiness">
            ${SYNTHETIC_CASE.stages
              .map(
                (st, i) => `
              <div class="c1-stage-chip c1-stage-chip--${st.state}">
                <div class="c1-stage-chip__top">
                  <span>0${i + 1}</span>
                  <span>${
                    st.state === 'complete'
                      ? 'Verified'
                      : st.state === 'flagged'
                        ? 'Human Review'
                        : 'Pending'
                  }</span>
                </div>
                <span class="c1-stage-chip__label">${st.label}</span>
                <span class="c1-stage-chip__detail">${st.detail}</span>
              </div>
            `
              )
              .join('')}
          </section>

          <div class="c1-workspace">
            <section class="c1-desk" aria-label="Interactive emerald document platen">
              <div class="c1-desk__head">
                <div>
                  <h1 class="c1-desk__title">Evidence Packet · ${SYNTHETIC_CASE.buyer}</h1>
                  <p class="c1-desk__sub">
                    Select any physical document layer to pull it onto the gold platen and trace matching figures.
                  </p>
                </div>
                <span class="c1-case-tag">${SYNTHETIC_CASE.caseId}</span>
              </div>

              <div class="c1-platen-grid">
                <div class="c1-doc-rail" role="tablist" aria-label="Evidence documents">
                  ${SYNTHETIC_CASE.documents
                    .map(
                      (item, idx) => `
                    <button
                      type="button"
                      role="tab"
                      aria-selected="${item.id === activeDocId}"
                      class="c1-folio-tab ${
                        item.id === activeDocId ? 'c1-folio-tab--active' : ''
                      } ${item.status === 'flagged' ? 'c1-folio-tab--flagged' : ''}"
                      style="--stagger: ${140 + idx * 65}ms"
                      data-doc-id="${item.id}"
                    >
                      <div class="c1-folio-tab__row">
                        <span class="c1-folio-tab__code">${item.code}</span>
                        <span class="c1-folio-tab__amt">${formatINR(item.amount)}</span>
                      </div>
                      <span class="c1-folio-tab__name">${item.title}</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>

                <div class="c1-platen-host" data-tilt>
                  <article class="c1-folio-card" data-tilt-surface>
                    <span class="c1-sheen" data-tilt-sheen aria-hidden="true"></span>
                    <div class="c1-folio-card__body">
                      <div class="c1-folio-card__top">
                        <div>
                          <span class="c1-folio-card__doclabel">
                            ${doc.issuer} · ${doc.date}
                          </span>
                          <h2 class="c1-folio-card__title">
                            ${doc.title} (${doc.code})
                          </h2>
                        </div>
                        <span
                          class="c1-gold-stamp ${
                            doc.status === 'flagged' ? 'c1-gold-stamp--flagged' : ''
                          }"
                        >
                          ${doc.statusText}
                        </span>
                      </div>

                      <p class="c1-folio-card__summary">${doc.summary}</p>

                      <div class="c1-field-list">
                        ${doc.fields
                          .map(
                            (f) => `
                          <div class="c1-field-row ${
                            f.match === 'warn' ? 'c1-field-row--warn' : ''
                          }">
                            <span>${f.k}</span>
                            <span class="c1-field-row__val">${f.v}</span>
                          </div>
                        `
                          )
                          .join('')}
                      </div>

                      ${
                        compareOpen
                          ? `<div class="c1-compare-box">
                              <strong>PO vs Delivery Comparison (Exp. C)</strong>
                              <span>PO Authorized: 100 units · ₹2,00,000 | Gate-Stamped LR: 90 units · ₹1,80,000</span>
                              <span>Unverified Gap: 10 units = ₹20,000 delivery discrepancy flagged before demand notice.</span>
                            </div>`
                          : ''
                      }

                      <div class="c1-folio-card__footer">
                        <span>Provenance (Illustrative): ${doc.evidenceRef}</span>
                        <button type="button" class="c1-btn" data-action="toggle-compare">
                          ${compareOpen ? 'Hide Variance Diff' : 'Compare PO vs Delivery'}
                        </button>
                      </div>
                    </div>
                  </article>
                </div>
              </div>

              <div class="c1-thread-strip">
                <div class="c1-thread-node">
                  <span class="c1-thread-node__k">Purchase Order</span>
                  <span class="c1-thread-node__v">₹2,00,000</span>
                </div>
                <div class="c1-thread-node">
                  <span class="c1-thread-node__k">GST Invoice</span>
                  <span class="c1-thread-node__v">₹2,00,000</span>
                </div>
                <div class="c1-thread-node c1-thread-node--warn">
                  <span class="c1-thread-node__k">Delivered Proof</span>
                  <span class="c1-thread-node__v">₹1,80,000</span>
                </div>
                <div class="c1-thread-node">
                  <span class="c1-thread-node__k">NEFT Applied</span>
                  <span class="c1-thread-node__v" data-paid-chip>${formatINR(paid)}</span>
                </div>
              </div>
            </section>

            <div class="c1-ledger-host" data-tilt>
              <aside class="c1-ledger" data-tilt-surface aria-label="Reconciled balance dossier">
                <span class="c1-sheen" data-tilt-sheen aria-hidden="true"></span>
                <div>
                  <span class="c1-ledger__eyebrow">Deterministic Invoice Balance</span>
                  <p class="c1-ledger__balance" data-balance-num>${formatINR(balance)}</p>
                  <p class="c1-ledger__sub">
                    ${SYNTHETIC_CASE.overdueDays} days past ${SYNTHETIC_CASE.creditDays}-day net terms · ₹1,30,000 undisputed delivered balance
                  </p>

                  <div class="c1-progress-wrap">
                    <div class="c1-progress-head">
                      <span>Settled (${paidPct}%) vs Flagged Gap (${discPct}%)</span>
                      <span>${formatINR(SYNTHETIC_CASE.amounts.invoice)}</span>
                    </div>
                    <div class="c1-progress-track">
                      <span class="c1-progress-paid" style="width: ${paidPct}%"></span>
                      <span class="c1-progress-gap" style="width: ${discPct}%"></span>
                    </div>
                  </div>
                </div>

                <div class="c1-waterfall">
                  <div class="c1-waterfall__row">
                    <span>Authorized PO Value</span>
                    <strong>₹2,00,000</strong>
                  </div>
                  <div class="c1-waterfall__row">
                    <span>Billed Tax Invoice</span>
                    <strong>₹2,00,000</strong>
                  </div>
                  <div class="c1-waterfall__row">
                    <span>Verified Delivery Value</span>
                    <strong>₹1,80,000</strong>
                  </div>
                  <div class="c1-waterfall__row">
                    <span>Payments Received</span>
                    <strong>− ${formatINR(paid)}</strong>
                  </div>
                  <div class="c1-waterfall__row">
                    <span>Open Invoice Balance</span>
                    <strong>${formatINR(balance)}</strong>
                  </div>
                </div>

                <div class="c1-alert-card" role="status">
                  <span class="c1-alert-card__title">
                    Delivery Discrepancy: ₹20,000 (Flagged for Human Review)
                  </span>
                  <span class="c1-alert-card__copy">
                    Invoice bills ₹2,00,000, but signed Lorry Receipt LR-8821 proves ₹1,80,000 delivery. Recovery demand holds ₹20,000 pending dispatch POD confirmation.
                  </span>
                </div>
              </aside>
            </div>
          </div>
        </div>
      `;

      wireHandlers();
    }

    let cleanupTilt = () => {};

    function wireHandlers() {
      cleanupTilt();
      cleanupTilt = attachTiltCards(root, {
        maxDeg: 3.5,
        sheenColor: 'rgba(227, 200, 136, 0.36)',
      });

      root.querySelectorAll('[data-doc-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeDocId = btn.getAttribute('data-doc-id');
          render();
        });
      });

      root.querySelector('[data-action="toggle-compare"]')?.addEventListener('click', () => {
        compareOpen = !compareOpen;
        render();
      });

      root.querySelector('[data-action="toggle-sim"]')?.addEventListener('click', () => {
        const prevBalance = getBalance();
        simulatedExtraPayment = simulatedExtraPayment > 0 ? 0 : 30000;
        const nextBalance = getBalance();
        render();
        const balEl = root.querySelector('[data-balance-num]');
        animateValue(balEl, prevBalance, nextBalance, 520, '₹');
      });
    }

    stageEl.appendChild(root);
    render();
    const initialBal = root.querySelector('[data-balance-num]');
    animateValue(initialBal, 40000, SYNTHETIC_CASE.amounts.invoiceBalance, 680, '₹');

    return () => {
      cleanupTilt();
    };
  };
})();
