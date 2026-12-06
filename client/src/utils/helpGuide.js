import { HELP_ENTRIES } from '../data/helpContent.js';
import { getValidationGateState } from './extractionStatus.js';
import { checkCaseDetailsAgainstInvoice } from './workspaceActions.js';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'do',
  'does',
  'for',
  'how',
  'happens',
  'i',
  'in',
  'is',
  'it',
  'me',
  'my',
  'of',
  'on',
  'the',
  'this',
  'that',
  'to',
  'what',
  'when',
  'where',
  'which',
  'why',
  'with',
]);

function normalizeSearchText(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(query) {
  const norm = normalizeSearchText(query);
  if (!norm) return { norm: '', tokens: [] };
  const allTokens = norm.split(' ').filter(Boolean);
  const meaningful = allTokens.filter((tok) => !STOP_WORDS.has(tok) && tok.length > 1);
  return {
    norm,
    tokens: meaningful.length > 0 ? meaningful : allTokens,
  };
}

export function searchHelpEntries(query, entries = HELP_ENTRIES, limit = 3) {
  const { norm, tokens } = tokenizeQuery(query);
  if (!norm || tokens.length === 0) return [];

  const scored = [];
  for (const entry of entries) {
    const titleNorm = normalizeSearchText(entry.title);
    const bodyNorm = normalizeSearchText(entry.body);
    const tagsNorm = (entry.tags || []).map((t) => normalizeSearchText(t));

    let score = 0;

    if (titleNorm.includes(norm)) score += 20;
    if (tagsNorm.some((tag) => tag === norm || tag.includes(norm))) score += 16;
    if (bodyNorm.includes(norm)) score += 10;

    let matchedTokenCount = 0;
    for (const tok of tokens) {
      let tokenScore = 0;
      if (titleNorm.includes(tok)) tokenScore += 5;
      if (tagsNorm.some((tag) => tag.includes(tok))) tokenScore += 4;
      if (bodyNorm.includes(tok)) tokenScore += 2;
      if (tokenScore > 0) {
        matchedTokenCount += 1;
        score += tokenScore;
      }
    }

    if (matchedTokenCount === tokens.length && tokens.length >= 2) {
      score += 6;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.entry);
}

export function computeNextStepGuidance(caseRecord) {
  if (!caseRecord) {
    return {
      summary: 'Create a case or try the sample case.',
      buttonLabel: 'Create a case',
      actionType: 'home_new',
      stageId: null,
    };
  }

  const docs = caseRecord.documents || [];
  if (docs.length === 0) {
    return {
      summary: 'Upload up to 6 PDF documents for this case to begin extraction.',
      buttonLabel: 'Go to Upload',
      actionType: 'stage_upload',
      stageId: 'upload',
    };
  }

  const unextracted =
    docs.every((d) => !d.extractStatus || d.extractStatus === 'ready') &&
    (caseRecord.extractedFields || []).length === 0;
  if (unextracted) {
    return {
      summary: 'Run Extract Documents on your uploaded PDFs to pull structured evidence.',
      buttonLabel: 'Go to Upload',
      actionType: 'stage_upload',
      stageId: 'upload',
    };
  }

  const caseCheck = checkCaseDetailsAgainstInvoice(caseRecord);
  if (caseCheck.hasBlockingMismatch) {
    return {
      summary: 'Resolve the Case details check mismatch against the extracted invoice.',
      buttonLabel: 'Review mismatch',
      actionType: 'case_details_check',
      stageId: 'extract',
    };
  }

  const gate = getValidationGateState(caseRecord);
  if (gate.needsReviewCount > 0) {
    const first = gate.needsReviewFields[0];
    return {
      summary: `${gate.needsReviewCount} field${gate.needsReviewCount === 1 ? '' : 's'} need${
        gate.needsReviewCount === 1 ? 's' : ''
      } your review: ${first?.label || 'Extracted field'}.`,
      buttonLabel: 'Review it',
      actionType: 'first_needs_review',
      stageId: 'extract',
    };
  }

  if (gate.awaitingConfirmCount > 0) {
    return {
      summary: `Confirm ${gate.awaitingConfirmCount} evidence-verified field(s) to continue to Reconcile.`,
      buttonLabel: 'Confirm fields',
      actionType: 'stage_extract',
      stageId: 'extract',
    };
  }

  const pendingDisc = (
    caseRecord.reconciliation?.discrepancies ||
    caseRecord.discrepancies ||
    []
  ).find((d) => d.decision === 'pending');
  if (pendingDisc) {
    return {
      summary: `Decide how to handle ${pendingDisc.title || 'the flagged discrepancy'} on Reconcile.`,
      buttonLabel: 'Go to Reconcile',
      actionType: 'reconcile_decision',
      stageId: 'reconcile',
    };
  }

  if (!caseRecord.draftApproved) {
    return {
      summary: 'Review the recovery report and approve your reminder draft (nothing is ever sent automatically).',
      buttonLabel: 'Go to Review',
      actionType: 'stage_review',
      stageId: 'review',
    };
  }

  return {
    summary: 'Reminder approved by you (not sent). Record payments or log follow-ups in Tracking.',
    buttonLabel: 'Open Tracking',
    actionType: 'stage_review_tracking',
    stageId: 'review',
  };
}
