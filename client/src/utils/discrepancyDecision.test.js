import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import { DeskGrid } from '../components/desk-view/DeskGrid.jsx';
import { ReconcileStage } from '../components/workspace/ReconcileStage.jsx';
import { createSyntheticCaseB } from '../data/syntheticCases.js';
import {
  getDiscrepancyDecisionMeta,
  persistSnapshotWithRollback,
  submitDiscrepancyDecision,
} from './discrepancyDecision.js';

function makeSyntheticCaseWithDecision(decision, note = '') {
  const base = createSyntheticCaseB();
  const confirmedFields = base.extractedFields.map((f) => ({
    ...f,
    needsReview: false,
    confirmed: true,
    status: 'human_confirmed',
  }));
  const updatedDiscrepancies = base.discrepancies.map((d) =>
    d.id === 'disc-delivery-shortfall' ? { ...d, decision, note } : d
  );
  const draft = {
    ...base,
    extractedFields: confirmedFields,
    discrepancies: updatedDiscrepancies,
  };
  const reconciliation = reconcileCaseDocuments(draft);
  return {
    ...draft,
    reconciliation,
    financials: reconciliation.financials,
    evidence: {
      received: [],
      missing: [],
      conflicting: [],
      needsConfirmation: [],
      counts: { verifiedDocs: 4, totalDocs: 4, totalExpectedCoreDocs: 3, confirmedFields: confirmedFields.length, totalFields: confirmedFields.length, readinessPct: 100 },
    },
  };
}

describe('Discrepancy Decision Persistence & Button Hiding', () => {
  it('maps pending, confirm, dispute, and ignore metadata cleanly', () => {
    expect(getDiscrepancyDecisionMeta('pending')).toMatchObject({
      isSaved: false,
      badgeLabel: 'PENDING',
    });
    expect(getDiscrepancyDecisionMeta('confirm')).toMatchObject({
      isSaved: true,
      badgeLabel: 'CONFIRMED',
      displayLabel: 'Confirmed',
    });
    expect(getDiscrepancyDecisionMeta('dispute')).toMatchObject({
      isSaved: true,
      badgeLabel: 'DISPUTED',
      displayLabel: 'Disputed',
    });
    expect(getDiscrepancyDecisionMeta('ignore')).toMatchObject({
      isSaved: true,
      badgeLabel: 'IGNORED',
      displayLabel: 'Ignored',
    });
  });

  it('shows Confirm, Dispute, and Ignore buttons only while pending in ReconcileStage and hides them after Confirm, Dispute, or Ignore', () => {
    const pendingCase = makeSyntheticCaseWithDecision('pending', '');
    const pendingHtml = renderToStaticMarkup(
      createElement(ReconcileStage, {
        caseRecord: pendingCase,
        onSaveDecision: () => {},
      })
    );
    expect(pendingHtml).toContain('Confirm Discrepancy');
    expect(pendingHtml).toContain('Dispute Buyer Claim');
    expect(pendingHtml).toContain('Ignore with Note');
    expect(pendingHtml).not.toContain('Change Decision');

    for (const tc of [
      { decision: 'confirm', badge: 'CONFIRMED', label: 'Confirmed', note: 'Accepted short delivery' },
      { decision: 'dispute', badge: 'DISPUTED', label: 'Disputed', note: 'Awaiting carrier proof' },
      { decision: 'ignore', badge: 'IGNORED', label: 'Ignored', note: 'Approved sample tolerance' },
    ]) {
      const savedCase = makeSyntheticCaseWithDecision(tc.decision, tc.note);
      const html = renderToStaticMarkup(
        createElement(ReconcileStage, {
          caseRecord: savedCase,
          onSaveDecision: () => {},
        })
      );
      expect(html).toContain(tc.badge);
      expect(html).toContain(`Review decision: ${tc.label}`);
      expect(html).toContain(tc.note);
      expect(html).toContain('Change Decision');
      expect(html).not.toContain('Confirm Discrepancy');
      expect(html).not.toContain('Dispute Buyer Claim');
      expect(html).not.toContain('Ignore with Note');
    }
  });

  it('hides Confirm, Dispute, and Ignore buttons in DeskGrid callout once a decision is saved and shows Change Decision', () => {
    const pendingCase = makeSyntheticCaseWithDecision('pending', '');
    const pendingDeskHtml = renderToStaticMarkup(
      createElement(DeskGrid, {
        caseRecord: pendingCase,
        nodes: [],
        selectedDocId: null,
        onSelectDoc: () => {},
        reconcileSeqNonce: 0,
        challanLabelVisible: true,
        onSaveDecision: () => {},
        prefersReduced: true,
        isMobile: false,
        tabHidden: false,
      })
    );
    expect(pendingDeskHtml).toContain('>Confirm<');
    expect(pendingDeskHtml).toContain('>Dispute<');
    expect(pendingDeskHtml).toContain('>Ignore<');
    expect(pendingDeskHtml).not.toContain('Change Decision');

    const confirmedCase = makeSyntheticCaseWithDecision('confirm', 'Gate receipt verified');
    const confirmedDeskHtml = renderToStaticMarkup(
      createElement(DeskGrid, {
        caseRecord: confirmedCase,
        nodes: [],
        selectedDocId: null,
        onSelectDoc: () => {},
        reconcileSeqNonce: 0,
        challanLabelVisible: true,
        onSaveDecision: () => {},
        prefersReduced: true,
        isMobile: false,
        tabHidden: false,
      })
    );
    expect(confirmedDeskHtml).toContain('CONFIRMED');
    expect(confirmedDeskHtml).toContain('Review decision: Confirmed');
    expect(confirmedDeskHtml).toContain('Gate receipt verified');
    expect(confirmedDeskHtml).toContain('Change Decision');
    expect(confirmedDeskHtml).not.toContain('>Confirm<');
    expect(confirmedDeskHtml).not.toContain('>Dispute<');
    expect(confirmedDeskHtml).not.toContain('>Ignore<');
  });

  it('preserves existing reconciliation calculations unchanged across decision states', () => {
    const pendingRecon = makeSyntheticCaseWithDecision('pending', '').reconciliation;
    const confirmedRecon = makeSyntheticCaseWithDecision('confirm', 'Verified').reconciliation;
    const ignoredRecon = makeSyntheticCaseWithDecision('ignore', 'Approved waiver').reconciliation;

    expect(confirmedRecon.financials.invoiceBalanceClaimedPaise).toBe(
      pendingRecon.financials.invoiceBalanceClaimedPaise
    );
    expect(confirmedRecon.financials.discrepancyUnderReviewPaise).toBe(
      pendingRecon.financials.discrepancyUnderReviewPaise
    );
    expect(confirmedRecon.financials.undisputedDeliveredBalancePaise).toBe(
      pendingRecon.financials.undisputedDeliveredBalancePaise
    );
    expect(ignoredRecon.financials.invoiceBalanceClaimedPaise).toBe(
      pendingRecon.financials.invoiceBalanceClaimedPaise
    );
  });

  it('prevents duplicate submissions, rolls back failed saves, and does not show false success on save error', async () => {
    let calls = 0;
    const dupResult = await submitDiscrepancyDecision({
      discrepancyId: 'disc-delivery-shortfall',
      decision: 'confirm',
      rawNote: 'ok',
      isSaving: true,
      onSaveDecision: async () => {
        calls += 1;
      },
    });
    expect(dupResult.skipped).toBe(true);
    expect(calls).toBe(0);

    const ignoreMissingNote = await submitDiscrepancyDecision({
      discrepancyId: 'disc-delivery-shortfall',
      decision: 'ignore',
      rawNote: '   ',
      isSaving: false,
      onSaveDecision: async () => {
        calls += 1;
      },
    });
    expect(ignoreMissingNote.ok).toBe(false);
    expect(ignoreMissingNote.noteError).toContain('required');
    expect(calls).toBe(0);

    const prevSnapshot = [{ id: 'c1', discrepancies: [{ id: 'd1', decision: 'pending', note: '' }] }];
    const nextSnapshot = [{ id: 'c1', discrepancies: [{ id: 'd1', decision: 'confirm', note: 'hi' }] }];
    let activeSnapshot = prevSnapshot;

    const failedOutcome = await submitDiscrepancyDecision({
      discrepancyId: 'd1',
      decision: 'confirm',
      rawNote: 'hi',
      isSaving: false,
      onSaveDecision: () =>
        persistSnapshotWithRollback({
          prevSnapshot,
          nextSnapshot,
          applySnapshot: (s) => {
            activeSnapshot = s;
          },
          persistFn: async () => {
            throw new Error('Storage quota exceeded');
          },
        }),
    });

    expect(failedOutcome.ok).toBe(false);
    expect(failedOutcome.saveError).toBe('Storage quota exceeded');
    // Snapshot was rolled back cleanly to pending; never shows confirmed state
    expect(activeSnapshot).toBe(prevSnapshot);
    expect(activeSnapshot[0].discrepancies[0].decision).toBe('pending');
  });
});
