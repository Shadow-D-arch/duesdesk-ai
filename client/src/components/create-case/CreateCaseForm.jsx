import { useState } from 'react';
import { parseRupeesToPaise, formatINR } from '@shared/constants/money.js';
import { CreateCaseInputSchema } from '../../schemas/index.js';

export function CreateCaseForm({ onSubmit, onCancel }) {
  const [form, setForm] = useState({
    buyerName: '',
    supplierName: '',
    invoiceRef: '',
    invoiceAmountRupees: '',
  });
  const [errors, setErrors] = useState({});

  const parsedPaise = parseRupeesToPaise(form.invoiceAmountRupees);

  function handleChange(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const amountPaise = parseRupeesToPaise(form.invoiceAmountRupees);

    const parsed = CreateCaseInputSchema.safeParse({
      buyerName: form.buyerName,
      buyerEmail: null,
      supplierName: form.supplierName,
      invoiceRef: form.invoiceRef,
      invoiceAmountPaise: amountPaise ?? -1,
      invoiceDate: null,
      dueDate: null,
      reminderIntervalDays: 7,
    });

    if (!parsed.success) {
      const nextErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'invoiceAmountPaise') {
          nextErrors.invoiceAmountRupees =
            'Enter a valid positive INR amount (converted deterministically to paise).';
        } else if (key) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    await onSubmit(parsed.data);
  }

  return (
    <form className="panel" onSubmit={handleSubmit} noValidate>
      <div className="panel__head">
        <div>
          <h2 className="panel__title">New Recovery Case</h2>
          <p className="panel__sub">
            Enter only your four core details. Invoice dates are populated automatically once extracted and verified; reminder cadence defaults to 7 days.
          </p>
        </div>
      </div>

      <div className="form-grid">
        <div className="field-group">
          <label className="field-label" htmlFor="buyerName">
            Buyer Company *
          </label>
          <input
            id="buyerName"
            type="text"
            className="field-input"
            placeholder="e.g., Kaveri Precision Castings Pvt. Ltd."
            value={form.buyerName}
            onChange={handleChange('buyerName')}
          />
          {errors.buyerName && <span className="field-error">{errors.buyerName}</span>}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="supplierName">
            Supplier Company *
          </label>
          <input
            id="supplierName"
            type="text"
            className="field-input"
            placeholder="Your MSME business name"
            value={form.supplierName}
            onChange={handleChange('supplierName')}
          />
          {errors.supplierName && <span className="field-error">{errors.supplierName}</span>}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="invoiceRef">
            Invoice Ref *
          </label>
          <input
            id="invoiceRef"
            type="text"
            className="field-input mono"
            placeholder="INV-2026-0901"
            value={form.invoiceRef}
            onChange={handleChange('invoiceRef')}
          />
          {errors.invoiceRef && <span className="field-error">{errors.invoiceRef}</span>}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="invoiceAmountRupees">
            Claimed Amount (₹ INR) *
          </label>
          <input
            id="invoiceAmountRupees"
            type="text"
            inputMode="decimal"
            className="field-input mono"
            placeholder="200000 or 2,00,000.00"
            value={form.invoiceAmountRupees}
            onChange={handleChange('invoiceAmountRupees')}
          />
          <span className="field-hint mono">
            {parsedPaise !== null
              ? `Stored as ${parsedPaise} integer paise (${formatINR(parsedPaise)})`
              : 'Parsed deterministically to integer paise'}
          </span>
          {errors.invoiceAmountRupees && (
            <span className="field-error">{errors.invoiceAmountRupees}</span>
          )}
        </div>
      </div>

      <div className="btn-group">
        <button type="submit" className="btn btn--primary" data-submit-create-case>
          Continue to Upload Documents
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
