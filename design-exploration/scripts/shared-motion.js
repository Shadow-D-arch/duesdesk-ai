(function initSharedExploration() {
  const INR_FMT = new Intl.NumberFormat('en-IN');

  const SYNTHETIC_CASE = {
    caseId: 'CASE-KVR-2026-0814',
    supplier: 'Vindhya Alloy Forgings Pvt. Ltd.',
    buyer: 'Kaveri Precision Castings Pvt. Ltd.',
    buyerGstin: '29AABCK4812D1Z7',
    creditDays: 30,
    overdueDays: 18,
    amounts: {
      po: 200000,
      invoice: 200000,
      delivery: 180000,
      payment: 50000,
      invoiceBalance: 150000,
      deliveryDiscrepancy: 20000,
      undisputedDeliveredBalance: 130000,
    },
    stages: [
      { id: 'intake', label: 'Document Intake', state: 'complete', detail: '4 artifacts indexed (synthetic)' },
      { id: 'verification', label: 'Evidence Verification', state: 'complete', detail: 'PO & Invoice totals aligned' },
      { id: 'reconciliation', label: 'Financial Reconciliation', state: 'complete', detail: '₹50,000 NEFT applied' },
      { id: 'discrepancy', label: 'Discrepancy Detection', state: 'flagged', detail: '₹20,000 short delivery flagged' },
      { id: 'recovery', label: 'Recovery Preparation', state: 'pending', detail: 'Awaiting human review on ₹20,000 gap' },
    ],
    documents: [
      {
        id: 'po',
        code: 'PO-2026-409',
        title: 'Purchase Order',
        shortTitle: 'PO',
        issuer: 'Kaveri Procurement Desk',
        date: '02 Nov 2026',
        amount: 200000,
        qty: '100 units @ ₹2,000',
        status: 'verified',
        statusText: 'Contract Baseline',
        summary: 'Approved order for 100 CNC-machined housings @ ₹2,000/unit (tax-inclusive demo schedule).',
        evidenceRef: 'Page 1 · Clause 3 Rate Table',
        fields: [
          { k: 'Authorized Total', v: '₹2,00,000', match: 'ok' },
          { k: 'Ordered Quantity', v: '100 units', match: 'ok' },
          { k: 'Payment Terms', v: '30 days net', match: 'neutral' },
        ],
      },
      {
        id: 'invoice',
        code: 'INV-2026-0814',
        title: 'GST Tax Invoice',
        shortTitle: 'Invoice',
        issuer: 'Vindhya Alloy Forgings',
        date: '06 Nov 2026',
        amount: 200000,
        qty: '100 units @ ₹2,000',
        status: 'verified',
        statusText: 'Matches PO Total',
        summary: 'Billed full contracted batch of 100 units. Remaining receivable after NEFT: ₹1,50,000.',
        evidenceRef: 'Page 1 · Tax Summary Block',
        fields: [
          { k: 'Invoice Total', v: '₹2,00,000', match: 'ok' },
          { k: 'Payment Applied', v: '₹50,000', match: 'ok' },
          { k: 'Invoice Balance', v: '₹1,50,000', match: 'accent' },
        ],
      },
      {
        id: 'delivery',
        code: 'LR-8821',
        title: 'Delivery Receipt (LR)',
        shortTitle: 'Delivery',
        issuer: 'Deccan Freight Logistics',
        date: '07 Nov 2026',
        amount: 180000,
        qty: '90 units accepted',
        status: 'flagged',
        statusText: '₹20,000 Discrepancy',
        summary: 'Consignee gate stamp records 90 units received (₹1,80,000 value) — 10 units short of invoice.',
        evidenceRef: 'Page 1 · Gate Stamp Remarks',
        fields: [
          { k: 'Delivered Value', v: '₹1,80,000', match: 'warn' },
          { k: 'Accepted Quantity', v: '90 of 100 units', match: 'warn' },
          { k: 'Shortage Flag', v: '₹20,000 (Review)', match: 'warn' },
        ],
      },
      {
        id: 'payment',
        code: 'UTR-904821',
        title: 'Payment Record',
        shortTitle: 'Payment',
        issuer: 'HDFC NEFT Advice',
        date: '25 Nov 2026',
        amount: 50000,
        qty: 'Part settlement',
        status: 'partial',
        statusText: 'Partial Receipt',
        summary: 'Verified ₹50,000 bank credit reducing ₹2,00,000 invoice down to ₹1,50,000 open balance.',
        evidenceRef: 'Line 14 · Remittance Ref',
        fields: [
          { k: 'Credited Amount', v: '₹50,000', match: 'ok' },
          { k: 'Settlement Ref', v: 'HDFC-NEFT-814', match: 'neutral' },
          { k: 'Remaining Balance', v: '₹1,50,000', match: 'accent' },
        ],
      },
    ],
  };

  function formatINR(num) {
    return '₹' + INR_FMT.format(Math.round(num));
  }

  function reducedMotion() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function canFineHoverTilt() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !reducedMotion()
    );
  }

  function animateValue(el, fromVal, toVal, durationMs = 520, prefix = '₹') {
    if (!el) return;
    if (reducedMotion() || durationMs <= 0) {
      el.textContent = prefix + INR_FMT.format(toVal);
      return;
    }

    const start = performance.now();
    let rafId = 0;

    function tick(now) {
      const t = Math.min((now - start) / durationMs, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(fromVal + (toVal - fromVal) * eased);
      el.textContent = prefix + INR_FMT.format(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }

  /**
   * Attaches bounded pointer-following 3D perspective tilt + localized glare sheen
   * to elements matching selector inside root. Writes only to surface transform + sheen leaf.
   */
  function attachTiltCards(root, { selector = '[data-tilt]', maxDeg = 4, sheenColor = 'rgba(255,255,255,0.42)' } = {}) {
    const cleanups = [];
    if (!canFineHoverTilt()) return () => {};

    const hosts = root.querySelectorAll(selector);
    hosts.forEach((host) => {
      const surface = host.querySelector('[data-tilt-surface]') || host;
      const sheen = host.querySelector('[data-tilt-sheen]');
      let rafId = 0;
      let state = { rx: 0, ry: 0, gx: 50, gy: 50, active: false };

      function paint() {
        rafId = 0;
        if (state.active) {
          surface.setAttribute('data-tilting', 'true');
          surface.style.transform = `rotateX(${state.rx.toFixed(2)}deg) rotateY(${state.ry.toFixed(2)}deg) translate3d(0, -3px, 0)`;
          if (sheen) {
            sheen.style.opacity = '1';
            sheen.style.background = `radial-gradient(280px circle at ${state.gx.toFixed(1)}% ${state.gy.toFixed(1)}%, ${sheenColor}, transparent 72%)`;
          }
        } else {
          surface.removeAttribute('data-tilting');
          surface.style.transform = '';
          if (sheen) {
            sheen.style.opacity = '0';
          }
        }
      }

      function onMove(e) {
        if (e.pointerType !== 'mouse') return;
        const r = host.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const px = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
        const py = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
        state = {
          rx: (0.5 - py) * 2 * maxDeg,
          ry: (px - 0.5) * 2 * maxDeg,
          gx: px * 100,
          gy: py * 100,
          active: true,
        };
        if (!rafId) rafId = requestAnimationFrame(paint);
      }

      function onLeave() {
        state = { rx: 0, ry: 0, gx: 50, gy: 50, active: false };
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        paint();
      }

      host.addEventListener('pointermove', onMove);
      host.addEventListener('pointerleave', onLeave);
      host.addEventListener('pointercancel', onLeave);

      cleanups.push(() => {
        if (rafId) cancelAnimationFrame(rafId);
        host.removeEventListener('pointermove', onMove);
        host.removeEventListener('pointerleave', onLeave);
        host.removeEventListener('pointercancel', onLeave);
      });
    });

    return () => cleanups.forEach((fn) => fn());
  }

  window.DuesDeskExploration = {
    SYNTHETIC_CASE,
    formatINR,
    reducedMotion,
    animateValue,
    attachTiltCards,
  };
})();
