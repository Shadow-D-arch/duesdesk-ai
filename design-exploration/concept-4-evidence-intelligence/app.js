(function initEvidenceIntelligenceDesk() {
  const appEl = document.getElementById('app');
  if (!appEl) return;

  const INR = new Intl.NumberFormat('en-IN');
  const formatINR = (val) => '₹' + INR.format(Math.round(val));

  const reducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const supportsFineHoverTilt = () =>
    Boolean(
      window.matchMedia &&
        window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
        !reducedMotion()
    );

  // Synthetic demonstration dataset matching exact specification
  const CASE_DATA = {
    caseId: 'CASE-KVR-0814',
    supplier: 'Vindhya Alloy Forgings Pvt. Ltd.',
    buyer: 'Kaveri Precision Castings Pvt. Ltd.',
    poTotal: 200000,
    invoiceTotal: 200000,
    deliveryTotal: 180000,
    basePayment: 50000,
    deliveryVariance: 20000,
    documents: [
      {
        id: 'po',
        code: 'PO-2026-409',
        title: 'Purchase Order',
        shortLabel: 'Purchase Order',
        issuer: 'Kaveri Procurement Desk',
        date: '02 Nov 2026',
        amount: 200000,
        status: 'verified',
        tag: 'Contract Baseline',
        summary: 'Authorized 100 CNC-machined steel housings @ ₹2,000/unit with 30-day credit terms.',
        evidenceRef: 'Page 1 · Clause 3 Rate Schedule',
        fields: [
          { k: 'Authorized Amount', v: '₹2,00,000', tone: 'ok' },
          { k: 'Ordered Quantity', v: '100 units', tone: 'ok' },
          { k: 'Payment Terms', v: '30 days net', tone: 'neutral' },
        ],
      },
      {
        id: 'invoice',
        code: 'INV-2026-0814',
        title: 'GST Tax Invoice',
        shortLabel: 'GST Invoice',
        issuer: 'Vindhya Alloy Forgings',
        date: '06 Nov 2026',
        amount: 200000,
        status: 'verified',
        tag: 'Matches PO',
        summary: 'Tax invoice billed for full 100-unit contract batch (₹2,00,000). Overdue 18 days beyond credit period.',
        evidenceRef: 'Page 1 · Tax Invoice Line Table',
        fields: [
          { k: 'Invoiced Value', v: '₹2,00,000', tone: 'ok' },
          { k: 'Linked PO Ref', v: 'PO-2026-409', tone: 'ok' },
          { k: 'Overdue Aging', v: '18 days past due', tone: 'neutral' },
        ],
      },
      {
        id: 'delivery',
        code: 'LR-8821',
        title: 'Delivery Receipt (LR)',
        shortLabel: 'Delivery Receipt',
        issuer: 'Deccan Freight Logistics',
        date: '07 Nov 2026',
        amount: 180000,
        status: 'flagged',
        tag: '−₹20,000 Gap',
        summary: 'Signed gate stamp confirms receipt of 90 units (₹1,80,000 value) — 10 units short of invoice total.',
        evidenceRef: 'Page 1 · Consignee Gate Stamp',
        fields: [
          { k: 'Delivered Value', v: '₹1,80,000', tone: 'warn' },
          { k: 'Accepted Qty', v: '90 of 100 units', tone: 'warn' },
          { k: 'Variance Flag', v: '₹20,000 (Review)', tone: 'warn' },
        ],
      },
      {
        id: 'payment',
        code: 'UTR-904821',
        title: 'Payment Record',
        shortLabel: 'Payment Record',
        issuer: 'HDFC NEFT Bank Advice',
        date: '25 Nov 2026',
        amount: 50000,
        status: 'partial',
        tag: 'Part Settled',
        summary: 'Partial NEFT remittance credited against INV-2026-0814; deducted cleanly from balance.',
        evidenceRef: 'Statement Row 14 · UTR-904821',
        fields: [
          { k: 'Payment Credited', v: '₹50,000', tone: 'ok' },
          { k: 'Bank Channel', v: 'NEFT Remittance', tone: 'neutral' },
          { k: 'Status', v: 'Verified Partial', tone: 'ok' },
        ],
      },
    ],
    relations: [
      {
        id: 'po-invoice',
        label: 'PO ↔ Invoice',
        stateText: 'Matched · ₹2,00,000',
        nodes: ['po', 'invoice'],
        tone: 'emerald',
        title: 'PO ↔ Invoice Relationship: Verified Match',
        detail:
          'Purchase Order PO-2026-409 (100 units @ ₹2,000 = ₹2,00,000) aligns cleanly with GST Tax Invoice INV-2026-0814.',
      },
      {
        id: 'invoice-delivery',
        label: 'Invoice ↔ Delivery',
        stateText: 'Discrepancy · ₹20,000',
        nodes: ['invoice', 'delivery'],
        tone: 'crimson',
        title: 'Discrepancy Detected: ₹20,000 Short Delivery (Flagged for Human Review)',
        detail:
          'Invoice bills ₹2,00,000 (100 units), whereas signed Delivery Receipt LR-8821 verifies only 90 units delivered (₹1,80,000). DuesDesk preserves ₹1,50,000 invoice balance and isolates ₹20,000 for human review rather than auto-deducting.',
      },
      {
        id: 'payment-invoice',
        label: 'Payment ↔ Invoice',
        stateText: 'Partial · ₹50,000',
        nodes: ['payment', 'invoice'],
        tone: 'amber',
        title: 'Payment ↔ Invoice Relationship: Partial Settlement Applied',
        detail:
          'Verified NEFT payment advice reduces invoice open outstanding to ₹1,50,000 and undisputed delivered balance to ₹1,30,000.',
      },
    ],
  };

  let state = {
    activeDocId: 'delivery',
    activeRelationId: 'invoice-delivery',
    extraPayment: 0,
    draftCopied: false,
    openingDone: false,
  };

  let tiltCleanups = [];

  function clearTilts() {
    tiltCleanups.forEach((fn) => fn());
    tiltCleanups = [];
  }

  function attachPointerTilt(container) {
    clearTilts();
    if (!supportsFineHoverTilt()) return;

    container.querySelectorAll('[data-tilt-card]').forEach((card) => {
      const sheen = card.querySelector('[data-sheen]');
      let rafId = 0;
      let pointer = { rx: 0, ry: 0, gx: 50, gy: 50, active: false };

      function paint() {
        rafId = 0;
        if (pointer.active) {
          card.setAttribute('data-tilting', 'true');
          card.style.transform = `rotateX(${pointer.rx.toFixed(2)}deg) rotateY(${pointer.ry.toFixed(2)}deg) translate3d(0, -2px, 0)`;
          if (sheen) {
            sheen.style.opacity = '1';
            sheen.style.background = `radial-gradient(240px circle at ${pointer.gx.toFixed(1)}% ${pointer.gy.toFixed(1)}%, rgba(251, 191, 36, 0.24), transparent 72%)`;
          }
        } else {
          card.removeAttribute('data-tilting');
          card.style.transform = '';
          if (sheen) sheen.style.opacity = '0';
        }
      }

      const onMove = (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const px = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
        const py = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
        pointer = {
          rx: (0.5 - py) * 5.2,
          ry: (px - 0.5) * 5.2,
          gx: px * 100,
          gy: py * 100,
          active: true,
        };
        if (!rafId) rafId = requestAnimationFrame(paint);
      };

      const onLeave = () => {
        pointer = { rx: 0, ry: 0, gx: 50, gy: 50, active: false };
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        paint();
      };

      card.addEventListener('pointermove', onMove);
      card.addEventListener('pointerleave', onLeave);
      card.addEventListener('pointercancel', onLeave);

      tiltCleanups.push(() => {
        if (rafId) cancelAnimationFrame(rafId);
        card.removeEventListener('pointermove', onMove);
        card.removeEventListener('pointerleave', onLeave);
        card.removeEventListener('pointercancel', onLeave);
      });
    });
  }

  function animateCounter(el, fromVal, toVal, durationMs = 460) {
    if (!el) return;
    if (reducedMotion() || fromVal === toVal) {
      el.textContent = formatINR(toVal);
      return;
    }
    const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / durationMs, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatINR(fromVal + (toVal - fromVal) * eased);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function getMetrics() {
    const payment = CASE_DATA.basePayment + state.extraPayment;
    const invoiceOutstanding = Math.max(CASE_DATA.invoiceTotal - payment, 0);
    const undisputedBalance = Math.max(CASE_DATA.deliveryTotal - payment, 0);
    return { payment, invoiceOutstanding, undisputedBalance };
  }

  function render({ animateFrom = null } = {}) {
    const { payment, invoiceOutstanding, undisputedBalance } = getMetrics();
    const activeDoc =
      CASE_DATA.documents.find((d) => d.id === state.activeDocId) || CASE_DATA.documents[0];
    const activeRel = CASE_DATA.relations.find((r) => r.id === state.activeRelationId) || null;
    const highlightedNodes = activeRel ? activeRel.nodes : [state.activeDocId];

    const paidPct = Math.round((payment / CASE_DATA.invoiceTotal) * 100);
    const undisputedPct = Math.round((undisputedBalance / CASE_DATA.invoiceTotal) * 100);
    const flaggedPct = Math.max(100 - paidPct - undisputedPct, 0);

    const isDiscrepancyFocused = state.activeRelationId === 'invoice-delivery' || state.activeDocId === 'delivery';

    appEl.innerHTML = `
      <header class="desk-header">
        <div class="brand-lockup">
          <div class="brand-emblem" aria-hidden="true">DD</div>
          <div>
            <div class="brand-title">DuesDesk AI · The Evidence Intelligence Desk</div>
            <div class="brand-tagline">From scattered documents to structured payment recovery.</div>
          </div>
        </div>

        <div class="header-controls">
          <span class="synthetic-pill">Concept 4 Prototype · Synthetic Case Data</span>
          <button type="button" class="btn btn--amber" data-action="toggle-payment">
            ${
              state.extraPayment > 0
                ? 'Reset Payment to ₹50,000'
                : 'Simulate +₹40,000 NEFT Payment'
            }
          </button>
          <button type="button" class="btn" data-action="replay-intro" title="Replay opening transformation">
            Replay Opening
          </button>
        </div>
      </header>

      <!-- A. Opening Experience: Scattered Documents -> AI Analysis -> Verified Recovery -->
      <section class="pipeline-banner" aria-label="Document to recovery transformation">
        <div class="pipe-step">
          <span class="pipe-step__badge pipe-step__badge--docs">01</span>
          <div>
            <div class="pipe-step__title">Scattered Documents</div>
            <div class="pipe-step__desc">PO, Tax Invoice, Lorry Receipt &amp; NEFT advice ingested</div>
          </div>
        </div>

        <svg class="pipe-conduit" viewBox="0 0 60 16" aria-hidden="true">
          <path d="M2 8 H54 M48 3 L55 8 L48 13" fill="none" class="pipe-conduit__path" />
        </svg>

        <div class="pipe-step">
          <span class="pipe-step__badge pipe-step__badge--ai">02</span>
          <div>
            <div class="pipe-step__title">AI Evidence Analysis</div>
            <div class="pipe-step__desc">Line-item relationships &amp; ₹20,000 gap flagged</div>
          </div>
        </div>

        <svg class="pipe-conduit" viewBox="0 0 60 16" aria-hidden="true">
          <path d="M2 8 H54 M48 3 L55 8 L48 13" fill="none" class="pipe-conduit__path" />
        </svg>

        <div class="pipe-step">
          <span class="pipe-step__badge pipe-step__badge--recovery">03</span>
          <div>
            <div class="pipe-step__title">Verified Financial Recovery</div>
            <div class="pipe-step__desc">Undisputed ₹1,30,000 claim isolated safely</div>
          </div>
        </div>
      </section>

      <div class="workspace-grid">
        <!-- B. Evidence Intake + Selected Document Inspector -->
        <aside class="intake-column" aria-label="Evidence intake and artifact inspector">
          <div class="panel-head">
            <h2 class="panel-title">Evidence Intake</h2>
            <span class="panel-kicker">4 ARTIFACTS</span>
          </div>

          <div class="intake-stack" role="tablist" aria-label="Case documents">
            ${CASE_DATA.documents
              .map((doc) => {
                const isActive = state.activeDocId === doc.id;
                const isRelated = highlightedNodes.includes(doc.id);
                const amountText = doc.id === 'payment' ? formatINR(payment) : formatINR(doc.amount);
                return `
                  <div class="artifact-tab-host">
                    <button
                      type="button"
                      role="tab"
                      aria-selected="${isActive}"
                      class="artifact-tab ${isActive ? 'artifact-tab--active' : ''} ${
                        doc.status === 'flagged' ? 'artifact-tab--flagged' : ''
                      } ${!isRelated ? 'artifact-tab--dimmed' : ''}"
                      data-tilt-card
                      data-select-doc="${doc.id}"
                    >
                      <span class="sheen-layer" data-sheen aria-hidden="true"></span>
                      <div class="artifact-tab__inner">
                        <div class="artifact-tab__top">
                          <span class="artifact-tab__code">${doc.code}</span>
                          <span class="artifact-tab__amt">${amountText}</span>
                        </div>
                        <span class="artifact-tab__name">${doc.title}</span>
                        <span class="artifact-tab__status">${doc.tag} · ${doc.date}</span>
                      </div>
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>

          <article class="inspector-card" aria-label="Extracted evidence fields">
            <div class="inspector-card__head">
              <div>
                <div class="inspector-card__type">${activeDoc.issuer}</div>
                <h3 class="inspector-card__title">${activeDoc.title} (${activeDoc.code})</h3>
              </div>
              <span class="inspector-chip ${
                activeDoc.status === 'flagged' ? 'inspector-chip--flagged' : ''
              }">
                ${activeDoc.tag}
              </span>
            </div>

            <div class="inspector-rows">
              ${activeDoc.fields
                .map((f) => {
                  const val =
                    activeDoc.id === 'payment' && f.k === 'Payment Credited'
                      ? formatINR(payment)
                      : f.v;
                  return `
                    <div class="inspector-row ${f.tone === 'warn' ? 'inspector-row--warn' : ''}">
                      <span>${f.k}</span>
                      <span class="mono">${val}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="inspector-provenance">
              Evidence Ref (Demo): ${activeDoc.evidenceRef}
            </div>
          </article>
        </aside>

        <!-- C. Evidence Intelligence Workspace (Ref 3 Connected Investigation Desk) -->
        <section class="desk-center" aria-label="Evidence intelligence network desk">
          <div class="panel-head" style="margin-bottom: 0;">
            <div>
              <h1 class="panel-title" style="font-size: 18px;">
                Evidence Intelligence Board · ${CASE_DATA.buyer}
              </h1>
              <p class="brand-tagline">
                Select any document node or evidence connection to inspect verified links and the ₹20,000 variance.
              </p>
            </div>
            <span class="panel-kicker">${CASE_DATA.caseId}</span>
          </div>

          <div class="network-board">
            <svg class="circuit-svg" viewBox="0 0 600 320" preserveAspectRatio="none" aria-hidden="true">
              <!-- Top-Left (PO) <-> Top-Right (Invoice) -->
              <path
                d="M190 78 H410"
                class="circuit-edge circuit-edge--emerald ${
                  state.activeRelationId === 'po-invoice' ? 'circuit-edge--active' : ''
                }"
              />
              <!-- Top-Right (Invoice) <-> Bottom-Left (Delivery) -->
              <path
                d="M450 118 V162 H150 V206"
                class="circuit-edge circuit-edge--crimson ${
                  state.activeRelationId === 'invoice-delivery' ? 'circuit-edge--active' : ''
                }"
              />
              <!-- Bottom-Right (Payment) <-> Top-Right (Invoice) -->
              <path
                d="M450 206 V118"
                class="circuit-edge circuit-edge--amber ${
                  state.activeRelationId === 'payment-invoice' ? 'circuit-edge--active' : ''
                }"
              />
            </svg>

            <div class="nodes-quad">
              ${CASE_DATA.documents
                .map((doc) => {
                  const isActive = state.activeDocId === doc.id;
                  const isRelated = highlightedNodes.includes(doc.id);
                  const val = doc.id === 'payment' ? formatINR(payment) : formatINR(doc.amount);
                  return `
                    <div class="desk-node-host">
                      <button
                        type="button"
                        class="desk-node ${isActive ? 'desk-node--active' : ''} ${
                          doc.status === 'flagged' ? 'desk-node--flagged' : ''
                        } ${!isRelated ? 'desk-node--dimmed' : ''}"
                        data-tilt-card
                        data-select-doc="${doc.id}"
                      >
                        <span class="sheen-layer" data-sheen aria-hidden="true"></span>
                        <div class="desk-node__top">
                          <span class="desk-node__code">${doc.code}</span>
                          <span class="desk-node__tag">${doc.tag}</span>
                        </div>
                        <div class="desk-node__title">${doc.shortLabel}</div>
                        <div class="desk-node__amount">${val}</div>
                        <div class="desk-node__meta">${doc.fields[1].v}</div>
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="edge-controls" role="group" aria-label="Evidence relationship selectors">
            ${CASE_DATA.relations
              .map((rel) => {
                const isSel = state.activeRelationId === rel.id;
                const stateLabel =
                  rel.id === 'payment-invoice'
                    ? `Partial · ${formatINR(payment)}`
                    : rel.stateText;
                return `
                  <button
                    type="button"
                    class="edge-pill ${isSel ? 'edge-pill--active' : ''} ${
                      rel.tone === 'crimson' ? 'edge-pill--warn' : ''
                    }"
                    aria-pressed="${isSel}"
                    data-select-rel="${rel.id}"
                  >
                    <span class="edge-pill__rel">${rel.label}</span>
                    <span class="edge-pill__state">${stateLabel}</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div
            class="relation-brief ${
              isDiscrepancyFocused ? 'relation-brief--discrepancy' : ''
            }"
            role="region"
            aria-live="polite"
          >
            <div class="relation-brief__head">
              <h3 class="relation-brief__title">
                ${activeRel ? activeRel.title : `${activeDoc.title} (${activeDoc.code})`}
              </h3>
              ${
                !isDiscrepancyFocused
                  ? `<button type="button" class="btn btn--amber" data-action="focus-discrepancy">
                       Inspect ₹20,000 Discrepancy
                     </button>`
                  : '<span class="synthetic-pill" style="background: rgba(239,68,68,0.2); border-color: rgba(239,68,68,0.5); color: #fecaca;">Flagged for Human Review</span>'
              }
            </div>
            <p class="relation-brief__copy">
              ${activeRel ? activeRel.detail : activeDoc.summary}
            </p>
            ${
              isDiscrepancyFocused
                ? `<div class="variance-compare">
                    <div class="variance-cell">
                      <span class="variance-cell__k">Invoiced (INV-2026-0814)</span>
                      <span class="variance-cell__v">100 units · ₹2,00,000</span>
                    </div>
                    <div class="variance-cell">
                      <span class="variance-cell__k">Delivered (LR-8821 POD)</span>
                      <span class="variance-cell__v">90 units · ₹1,80,000</span>
                    </div>
                    <div class="variance-cell variance-cell--warn">
                      <span class="variance-cell__k">Flagged Variance</span>
                      <span class="variance-cell__v">10 units · ₹20,000</span>
                    </div>
                  </div>`
                : ''
            }
          </div>
        </section>

        <!-- D & E: Financial Reconciliation + Recovery Preparation -->
        <aside class="right-column" aria-label="Financial reconciliation and recovery preparation">
          <section class="reconciliation-panel" aria-label="Deterministic financial reconciliation">
            <div class="panel-head" style="margin-bottom: 0;">
              <h2 class="panel-title">Financial Reconciliation</h2>
              <span class="panel-kicker">INR · EXACT</span>
            </div>

            <div class="balance-hero">
              <div class="balance-box balance-box--amber">
                <span class="balance-box__label">Invoice Outstanding</span>
                <span class="balance-box__val" data-counter="invoice">${formatINR(invoiceOutstanding)}</span>
                <span class="balance-box__note">₹2,00,000 invoice − ${formatINR(payment)} paid</span>
              </div>

              <div class="balance-box balance-box--emerald">
                <span class="balance-box__label">Undisputed Delivered</span>
                <span class="balance-box__val" data-counter="undisputed">${formatINR(undisputedBalance)}</span>
                <span class="balance-box__note">₹1,80,000 delivery − ${formatINR(payment)} paid</span>
              </div>
            </div>

            <div class="recon-bar-wrap">
              <div class="recon-bar-head">
                <span>Settled (${paidPct}%) · Undisputed (${undisputedPct}%)</span>
                <span>Flagged (${flaggedPct}%)</span>
              </div>
              <div class="recon-bar-track" aria-hidden="true">
                <span class="recon-seg-paid" style="width: ${paidPct}%"></span>
                <span class="recon-seg-undisputed" style="width: ${undisputedPct}%"></span>
                <span class="recon-seg-flagged" style="width: ${flaggedPct}%"></span>
              </div>
            </div>

            <table class="ledger-table">
              <tbody>
                <tr>
                  <th scope="row">Purchase Order (PO-2026-409)</th>
                  <td>₹2,00,000</td>
                </tr>
                <tr>
                  <th scope="row">GST Tax Invoice (INV-2026-0814)</th>
                  <td>₹2,00,000</td>
                </tr>
                <tr>
                  <th scope="row">Delivery Evidence (LR-8821)</th>
                  <td>₹1,80,000</td>
                </tr>
                <tr>
                  <th scope="row">Payment Received (NEFT)</th>
                  <td>− ${formatINR(payment)}</td>
                </tr>
                <tr>
                  <th scope="row">Invoice Outstanding</th>
                  <td>${formatINR(invoiceOutstanding)}</td>
                </tr>
                <tr>
                  <th scope="row">Undisputed Delivered Balance</th>
                  <td>${formatINR(undisputedBalance)}</td>
                </tr>
                <tr class="is-flagged">
                  <th scope="row">Delivery Variance (Human Review)</th>
                  <td>₹20,000</td>
                </tr>
              </tbody>
            </table>

            <div class="flag-callout" role="status">
              <strong>Policy Guardrail:</strong> The ₹20,000 delivery variance is preserved separately for human review and is <em>not</em> automatically deducted from the ${formatINR(invoiceOutstanding)} invoice balance.
            </div>
          </section>

          <section class="recovery-panel" aria-label="Recovery preparation brief">
            <div class="panel-head" style="margin-bottom: 0;">
              <h2 class="panel-title">Recovery Preparation</h2>
              <span class="panel-kicker">HUMAN APPROVAL</span>
            </div>

            <ul class="prep-list">
              <li class="prep-item">
                <span class="prep-dot prep-dot--ok" aria-hidden="true"></span>
                <span><strong>Verified:</strong> PO-2026-409, INV-2026-0814 (₹2,00,000), NEFT ${formatINR(payment)}.</span>
              </li>
              <li class="prep-item">
                <span class="prep-dot prep-dot--warn" aria-hidden="true"></span>
                <span><strong>Missing Evidence:</strong> Second dispatch challan or credit note for remaining 10 units.</span>
              </li>
              <li class="prep-item">
                <span class="prep-dot prep-dot--flag" aria-hidden="true"></span>
                <span><strong>Discrepancy Review:</strong> Confirm whether 10 units (₹20,000) were short-shipped before demanding full invoice total.</span>
              </li>
              <li class="prep-item">
                <span class="prep-dot prep-dot--ok" aria-hidden="true"></span>
                <span><strong>Suggested Next Action:</strong> Request undisputed ${formatINR(undisputedBalance)} immediate remittance while dispatch verifies LR-8821.</span>
              </li>
            </ul>

            <div class="draft-box">
              <div class="draft-box__top">
                <span class="draft-tag">Payment Reminder Draft · Approval Required</span>
                <button type="button" class="btn btn--emerald" data-action="copy-draft" style="min-height: 30px; padding: 0 10px; font-size: 11.5px;">
                  ${state.draftCopied ? 'Draft Copied (Demo)' : 'Copy Draft Text'}
                </button>
              </div>
              <p class="draft-copy" data-draft-body>
                "Dear Kaveri Accounts Team, referencing PO-2026-409 and Invoice INV-2026-0814 (₹2,00,000), we acknowledge ${formatINR(payment)} NEFT received. While our dispatch desk reviews the ₹20,000 quantity variance noted on LR-8821, please process the undisputed delivered balance of ${formatINR(undisputedBalance)} at the earliest."
              </p>
              <span class="draft-disclaimer">
                Illustrative draft only — not legal advice and not automatically transmitted.
              </span>
            </div>
          </section>
        </aside>
      </div>
    `;

    attachPointerTilt(appEl);
    wireEvents();

    if (animateFrom) {
      animateCounter(
        appEl.querySelector('[data-counter="invoice"]'),
        animateFrom.invoiceOutstanding,
        invoiceOutstanding
      );
      animateCounter(
        appEl.querySelector('[data-counter="undisputed"]'),
        animateFrom.undisputedBalance,
        undisputedBalance
      );
    }
  }

  function wireEvents() {
    appEl.querySelectorAll('[data-select-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const docId = btn.getAttribute('data-select-doc');
        state.activeDocId = docId;
        if (docId === 'delivery') state.activeRelationId = 'invoice-delivery';
        else if (docId === 'po') state.activeRelationId = 'po-invoice';
        else if (docId === 'payment') state.activeRelationId = 'payment-invoice';
        render();
      });
    });

    appEl.querySelectorAll('[data-select-rel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const relId = btn.getAttribute('data-select-rel');
        state.activeRelationId = relId;
        const rel = CASE_DATA.relations.find((r) => r.id === relId);
        if (rel && !rel.nodes.includes(state.activeDocId)) {
          state.activeDocId = rel.nodes[1];
        }
        render();
      });
    });

    appEl.querySelector('[data-action="focus-discrepancy"]')?.addEventListener('click', () => {
      state.activeDocId = 'delivery';
      state.activeRelationId = 'invoice-delivery';
      render();
    });

    appEl.querySelector('[data-action="toggle-payment"]')?.addEventListener('click', () => {
      const prev = getMetrics();
      state.extraPayment = state.extraPayment > 0 ? 0 : 40000;
      state.draftCopied = false;
      render({ animateFrom: prev });
    });

    appEl.querySelector('[data-action="replay-intro"]')?.addEventListener('click', () => {
      appEl.classList.remove('desk-app--opening');
      void appEl.offsetWidth;
      appEl.classList.add('desk-app--opening');
      state.openingDone = false;
      render({
        animateFrom: { invoiceOutstanding: 50000, undisputedBalance: 40000 },
      });
      window.setTimeout(() => {
        state.openingDone = true;
        appEl.classList.remove('desk-app--opening');
      }, 1100);
    });

    appEl.querySelector('[data-action="copy-draft"]')?.addEventListener('click', async () => {
      const text = appEl.querySelector('[data-draft-body]')?.textContent?.trim() || '';
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        }
      } catch {
        // Ignore clipboard errors in headless environments
      }
      state.draftCopied = true;
      render();
    });
  }

  render({ animateFrom: { invoiceOutstanding: 45000, undisputedBalance: 35000 } });
  window.setTimeout(() => {
    state.openingDone = true;
    appEl.classList.remove('desk-app--opening');
  }, 1100);
})();
