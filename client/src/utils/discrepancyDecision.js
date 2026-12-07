import { MAX_FREE_TEXT_LENGTH, validateFreeText } from '@shared/schemas/inputValidation.js';

export function getDiscrepancyDecisionMeta(decision) {
  switch (decision) {
    case 'confirm':
      return {
        decision: 'confirm',
        isSaved: true,
        badgeLabel: 'CONFIRMED',
        displayLabel: 'Confirmed',
        chipClass: 'status-chip--paid',
        deskBadgeClass: 'desk-field-badge--ok',
      };
    case 'dispute':
      return {
        decision: 'dispute',
        isSaved: true,
        badgeLabel: 'DISPUTED',
        displayLabel: 'Disputed',
        chipClass: 'status-chip--review',
        deskBadgeClass: 'desk-field-badge--review',
      };
    case 'ignore':
      return {
        decision: 'ignore',
        isSaved: true,
        badgeLabel: 'IGNORED',
        displayLabel: 'Ignored',
        chipClass: 'status-chip--uploaded',
        deskBadgeClass: 'desk-field-badge--ok',
      };
    default:
      return {
        decision: 'pending',
        isSaved: false,
        badgeLabel: 'PENDING',
        displayLabel: 'Needs review',
        chipClass: 'status-chip--review',
        deskBadgeClass: 'desk-field-badge--review',
      };
  }
}

/**
 * Validates note text and saves a discrepancy decision with duplicate-submit protection
 * and explicit failure feedback so failed saves never surface false success.
 */
export async function submitDiscrepancyDecision({
  discrepancyId,
  decision,
  rawNote,
  isSaving,
  onSaveDecision,
}) {
  if (!discrepancyId || !onSaveDecision || isSaving) {
    return { skipped: true, ok: false, noteError: null, saveError: null };
  }

  const check = validateFreeText(rawNote, {
    required: decision === 'ignore',
    maxLength: MAX_FREE_TEXT_LENGTH,
    label: 'Reviewer note',
  });
  if (!check.valid) {
    return { skipped: false, ok: false, noteError: check.error, saveError: null };
  }

  try {
    await Promise.resolve(onSaveDecision(discrepancyId, decision, check.value));
    return {
      skipped: false,
      ok: true,
      note: check.value,
      noteError: null,
      saveError: null,
    };
  } catch (err) {
    return {
      skipped: false,
      ok: false,
      noteError: null,
      saveError: err?.message || 'Could not save decision. Please retry.',
    };
  }
}

/**
 * Applies a state snapshot, persists via persistFn, and rolls back to prevSnapshot
 * on error so failed saves never leave stale optimistic UI state.
 */
export async function persistSnapshotWithRollback({
  prevSnapshot,
  nextSnapshot,
  applySnapshot,
  persistFn,
}) {
  applySnapshot(nextSnapshot);
  try {
    await persistFn(nextSnapshot);
  } catch (err) {
    applySnapshot(prevSnapshot);
    throw err;
  }
}
