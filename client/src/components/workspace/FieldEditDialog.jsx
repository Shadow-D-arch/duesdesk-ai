import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import {
  classifyExtractedFieldEditType,
  doesEditedValueMatchQuote,
  validateEditedFieldInput,
} from '../../utils/extractedFieldEdit.js';

export function FieldEditDialog({
  field,
  docLabel,
  onSave,
  onRevertToAi,
  onClose,
}) {
  const config = classifyExtractedFieldEditType(field);
  const originalAiValue =
    field?.aiOriginalValue !== undefined ? field.aiOriginalValue : field?.value;
  const aiReadDisplay = originalAiValue || 'Empty / not extracted';
  const isEdited = Boolean(field?.editedByYou);

  const [draftVal, setDraftVal] = useState(field?.value || '');
  const [reason, setReason] = useState(field?.editReason || '');
  const [valueError, setValueError] = useState('');
  const [reasonError, setReasonError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc, true);
    return () => document.removeEventListener('keydown', handleEsc, true);
  }, [onClose]);

  const trimmedDraft = draftVal.trim();
  const valueChangedFromCurrent =
    trimmedDraft.toLowerCase() !== String(field?.value ?? '').trim().toLowerCase();
  const needsReasonNow = config.requiresReason && valueChangedFromCurrent && Boolean(trimmedDraft);
  const quoteSource = field?.evidenceRef?.sourceText;
  const differsFromQuote =
    Boolean(trimmedDraft) && !doesEditedValueMatchQuote(trimmedDraft, quoteSource);

  function handleSubmit(e) {
    e.preventDefault();
    const res = validateEditedFieldInput(field, draftVal, reason);
    if (!res.valid) {
      setValueError(res.error || '');
      setReasonError(res.reasonError || '');
      return;
    }
    setValueError('');
    setReasonError('');
    onSave(field.id, res.value, res.reason);
  }

  return (
    <div
      className="field-edit-backdrop"
      data-field-edit-backdrop
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="field-edit-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="field-edit-title"
        data-field-edit-dialog={field.id}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h3 className="panel__title" id="field-edit-title">
              Edit {field.label}
            </h3>
            <span className="field-hint">{docLabel}</span>
          </div>
          <button
            type="button"
            className="btn btn--compact"
            onClick={onClose}
            aria-label="Close edit dialog"
          >
            <X size={14} aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        <div className="recon-check-card" style={{ padding: '8px 10px' }} data-ai-original-display>
          <span className="field-hint">
            AI read: <strong className="mono">{aiReadDisplay}</strong>
          </span>
          {quoteSource && quoteSource !== 'No verbatim quote' && (
            <span className="field-hint mono" style={{ fontSize: 11 }}>
              Quoted text: “{quoteSource}”
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }} noValidate>
          <div className="field-group">
            <label htmlFor="field-edit-value-input" className="field-label">
              Value ({config.kind})
            </label>
            <input
              ref={inputRef}
              id="field-edit-value-input"
              data-field-edit-input
              type={config.inputType}
              inputMode={config.inputMode}
              min={config.min}
              max={config.max}
              maxLength={config.maxLength}
              className="field-input mono"
              value={draftVal}
              onChange={(e) => {
                setDraftVal(e.target.value);
                setValueError('');
              }}
            />
            <span className="field-hint">{config.hint}</span>
            {valueError && (
              <span className="field-error" role="alert" data-extract-field-error>
                {valueError}
              </span>
            )}
          </div>

          {differsFromQuote && (
            <div className="desk-inspector-flag" role="status" data-quote-mismatch-warning>
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Your value differs from the quoted text</span>
            </div>
          )}

          {config.requiresReason && (
            <div className="field-group">
              <label htmlFor="field-edit-reason-input" className="field-label">
                Reason for edit {needsReasonNow ? '(required, 3-200 chars)' : '(optional if unchanged)'}
              </label>
              <input
                id="field-edit-reason-input"
                data-field-edit-reason
                type="text"
                maxLength={200}
                className="field-input"
                placeholder="Explain correction briefly (e.g. OCR misread digit)..."
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonError('');
                }}
              />
              {reasonError && (
                <span className="field-error" role="alert" data-extract-reason-error>
                  {reasonError}
                </span>
              )}
            </div>
          )}

          <div className="btn-group" style={{ justifyContent: 'space-between' }}>
            <div className="btn-group">
              <button
                type="submit"
                className="btn btn--primary btn--compact"
                data-field-edit-save
              >
                Save changes
              </button>
              <button
                type="button"
                className="btn btn--compact"
                onClick={onClose}
              >
                Cancel
              </button>
            </div>

            {isEdited && onRevertToAi && (
              <button
                type="button"
                className="btn btn--compact"
                data-field-revert-ai
                onClick={() => onRevertToAi(field.id)}
              >
                <RotateCcw size={12} aria-hidden="true" />
                <span>Revert to AI value</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
