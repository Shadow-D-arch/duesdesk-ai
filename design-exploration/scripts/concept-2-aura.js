(function registerAuraIntelligence() {
  window.DuesDeskConcepts = window.DuesDeskConcepts || {};

  window.DuesDeskConcepts.auraIntelligence = function mountAuraIntelligence(stageEl) {
    const { SYNTHETIC_CASE, formatINR, animateValue, attachTiltCards } =
      window.DuesDeskExploration;

    const orderIds = ['po', 'invoice', 'delivery', 'payment'];
    let activeIdx = 1; // Invoice foreground default
    let simExtraPaid = 0;
    let discrepancyExpanded = false;

    const root = document.createElement('div');
    root.className = 'c2-world';

    function getSlotClass(idx) {
      const len = orderIds.length;
      const diff = (idx - activeIdx + len) % len;
      if (diff === 0) return 'c2-glass-card--front';
      if (diff === len - 1) return 'c2-glass-card--left';
      if (diff === 1) return 'c2-glass-card--right';
      return 'c2-glass-card--back';
    }

    function getBalance() {
      return Math.max(SYNTHETIC_CASE.amounts.invoiceBalance - simExtraPaid, 0);
    }

    function getPaid() {
      return SYNTHETIC_CASE.amounts.payment + simExtraPaid;
    }

    function render() {
      const balance = getBalance();
      const paid = getPaid();
      const paidPct = Math.round((paid / SYNTHETIC_CASE.amounts.invoice) * 100);
      const discPct = Math.round(
        (SYNTHETIC_CASE.amounts.deliveryDiscrepancy / SYNTHETIC_CASE.amounts.invoice) * 100
      );

      root.innerHTML = `
        <div class="c2-shell">
          <header class="c2-topbar">
            <div class="c2-brand">
              <span class="c2-orb-mark" aria-hidden="true"></span>
              <div>
                <div class="c2-brand-name">DuesDesk · Aura Intelligence</div>
                <div class="c2-brand-tag">
                  Concept 2 (Reference B): Obsidian Glass Prism &amp; Amber Depth Stack
                </div>
              </div>
            </div>

            <div class="c2-pipeline-dots" aria-label="Workflow telemetry">
              ${SYNTHETIC_CASE.stages
                .map(
                  (s) => `
                <span class="c2-pnode c2-pnode--${s.state}">
                  <span class="c2-pnode__dot" aria-hidden="true"></span>
                  <span>${s.label.split(' ')[0]}</span>
                </span>
              `
                )
                .join('')}
            </div>

            <div class="c2-topbar-actions">
              <span class="c2-pill">Concept Preview · Synthetic</span>
              <button type="button" class="c2-btn" data-action="cycle-balance">
                ${simExtraPaid > 0 ? 'Reset ₹1,50,000' : 'Cycle Paid (+₹70,000)'}
              </button>
            </div>
          </header>

          <div class="c2-orbital-header">
            <h1 class="c2-orbital-title">${SYNTHETIC_CASE.buyer}</h1>
            <p class="c2-orbital-sub">
              Click any background glass prism or orbit tab to bring supporting documents into the foreground focus lens.
            </p>
          </div>

          <section class="c2-orbital-stage" aria-label="Orbital 3D glass document stack">
            ${orderIds
              .map((id, idx) => {
                const doc = SYNTHETIC_CASE.documents.find((d) => d.id === id);
                const slot = getSlotClass(idx);
                const isFront = slot === 'c2-glass-card--front';
                return `
                  <article
                    class="c2-glass-card ${slot}"
                    ${isFront ? 'data-tilt data-tilt-surface' : `data-orbit-idx="${idx}"`}
                    aria-label="${doc.title} ${doc.code}"
                  >
                    <span class="c2-sheen" data-tilt-sheen aria-hidden="true"></span>
                    <div class="c2-glass-card__content">
                      <div class="c2-glass-card__head">
                        <div>
                          <span class="c2-code">${doc.code} · ${doc.date}</span>
                          <h2 class="c2-card-title">${doc.title}</h2>
                        </div>
                        <span class="c2-status-tag ${
                          doc.status === 'flagged' ? 'c2-status-tag--flagged' : ''
                        }">
                          ${doc.statusText}
                        </span>
                      </div>

                      <p class="c2-card-summary">${doc.summary}</p>

                      <div class="c2-glass-fields">
                        ${doc.fields
                          .map(
                            (f) => `
                          <div class="c2-glass-row ${
                            f.match === 'warn' ? 'c2-glass-row--warn' : ''
                          }">
                            <span>${f.k}</span>
                            <strong>${f.v}</strong>
                          </div>
                        `
                          )
                          .join('')}
                      </div>

                      <div class="c2-card-foot">
                        <span>${doc.issuer}</span>
                        <span>${isFront ? doc.evidenceRef : 'Click to focus →'}</span>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </section>

          <div class="c2-orbit-nav" role="tablist" aria-label="Focus glass document">
            ${orderIds
              .map((id, idx) => {
                const doc = SYNTHETIC_CASE.documents.find((d) => d.id === id);
                return `
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${idx === activeIdx}"
                    class="c2-orbit-pill ${
                      idx === activeIdx ? 'c2-orbit-pill--active' : ''
                    }"
                    data-orbit-idx="${idx}"
                  >
                    ${doc.shortTitle} · ${formatINR(doc.amount)}
                  </button>
                `;
              })
              .join('')}
          </div>

          <section class="c2-horizon" aria-label="Reconciliation intelligence bar">
            <div>
              <span class="c2-balance-label">Open Invoice Balance</span>
              <p class="c2-balance-fig" data-c2-balance>${formatINR(balance)}</p>
              <span class="c2-balance-sub">
                ${SYNTHETIC_CASE.overdueDays} days overdue · PO ₹2,00,000 == Invoice ₹2,00,000
              </span>
            </div>

            <div class="c2-meter-block">
              <div class="c2-meter-stats">
                <span>PO: <strong>₹2,00,000</strong></span>
                <span>Delivery: <strong>₹1,80,000</strong></span>
                <span>Payment: <strong>${formatINR(paid)}</strong></span>
                <span>Gap: <strong>₹20,000</strong></span>
              </div>
              <div class="c2-amber-bar">
                <span class="c2-amber-bar__paid" style="width: ${paidPct}%"></span>
                <span class="c2-amber-bar__gap" style="width: ${discPct}%"></span>
              </div>
            </div>

            <button type="button" class="c2-btn" data-action="toggle-discrepancy">
              ${
                discrepancyExpanded
                  ? 'Hide ₹20,000 Review'
                  : 'Inspect ₹20,000 Discrepancy Flag'
              }
            </button>

            ${
              discrepancyExpanded
                ? `<div class="c2-discrepancy-box" role="status">
                    <span>
                      <strong>Flagged for Human Review:</strong> Invoice INV-2026-0814 bills ₹2,00,000, while LR-8821 records ₹1,80,000 accepted delivery (₹20,000 variance).
                    </span>
                    <span>Undisputed Collectible: <strong>₹1,30,000</strong></span>
                  </div>`
                : ''
            }
          </section>
        </div>
      `;

      wireHandlers();
    }

    let cleanupTilt = () => {};

    function wireHandlers() {
      cleanupTilt();
      cleanupTilt = attachTiltCards(root, {
        maxDeg: 4,
        sheenColor: 'rgba(251, 191, 36, 0.24)',
      });

      root.querySelectorAll('[data-orbit-idx]').forEach((el) => {
        el.addEventListener('click', () => {
          activeIdx = Number.parseInt(el.getAttribute('data-orbit-idx'), 10);
          render();
        });
      });

      root.querySelector('[data-action="toggle-discrepancy"]')?.addEventListener('click', () => {
        discrepancyExpanded = !discrepancyExpanded;
        render();
      });

      root.querySelector('[data-action="cycle-balance"]')?.addEventListener('click', () => {
        const prev = getBalance();
        simExtraPaid = simExtraPaid > 0 ? 0 : 70000;
        const next = getBalance();
        render();
        animateValue(root.querySelector('[data-c2-balance]'), prev, next, 540, '₹');
      });
    }

    stageEl.appendChild(root);
    render();
    animateValue(
      root.querySelector('[data-c2-balance]'),
      60000,
      SYNTHETIC_CASE.amounts.invoiceBalance,
      680,
      '₹'
    );

    return () => {
      cleanupTilt();
    };
  };
})();
