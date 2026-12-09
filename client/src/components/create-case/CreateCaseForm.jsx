import { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatINR } from '@shared/constants/money.js';
import {
  checkInvoiceRefPlausibility,
  checkPartyNamePlausibility,
  findDuplicateCase,
  validateOptionalAddress,
  validateOptionalChallanRef,
  validateOptionalContactName,
  validateOptionalGstin,
  validateOptionalPoRef,
  validateRupeeAmountInput,
} from '@shared/schemas/inputValidation.js';
import { CreateCaseInputSchema } from '../../schemas/index.js';

export function CreateCaseForm({
  existingCases = [],
  onSubmit,
  onOpenExisting,
  onCancel,
}) {
  const [form, setForm] = useState({
    buyerName: '',
    supplierName: '',
    supplierGstin: '',
    buyerGstin: '',
    invoiceRef: '',
    poRef: '',
    challanRef: '',
    buyerContactName: '',
    buyerAddress: '',
    invoiceAmountRupees: '',
  });
  const [errors, setErrors] = useState({});
  const [duplicateMatch, setDuplicateMatch] = useState(null);

  const liveAmount = validateRupeeAmountInput(form.invoiceAmountRupees, {
    label: 'Claimed amount',
  });
  const parsedPaise = liveAmount.valid ? liveAmount.paise : null;

  const buyerPlausibility = checkPartyNamePlausibility(form.buyerName, 'Buyer company');
  const supplierPlausibility = checkPartyNamePlausibility(form.supplierName, 'Supplier company');
  const invoiceRefPlausibility = checkInvoiceRefPlausibility(form.invoiceRef);
  const supplierGstinStatus = validateOptionalGstin(form.supplierGstin, 'Supplier GSTIN');
  const buyerGstinStatus = validateOptionalGstin(form.buyerGstin, 'Buyer GSTIN');
  const poRefStatus = validateOptionalPoRef(form.poRef);
  const challanRefStatus = validateOptionalChallanRef(form.challanRef);
  const buyerContactStatus = validateOptionalContactName(
    form.buyerContactName,
    'Buyer contact name'
  );
  const buyerAddressStatus = validateOptionalAddress(form.buyerAddress, 'Buyer address');

  function handleChange(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setErrors((prev) => ({ ...prev, [field]: undefined }));
      setDuplicateMatch(null);
    };
  }

  async function submitValidated(bypassDuplicate = false) {
    const amountCheck = validateRupeeAmountInput(form.invoiceAmountRupees, {
      label: 'Claimed amount',
    });

    if (!amountCheck.valid) {
      // Still parse remaining fields so all errors surface together cleanly
      const partial = CreateCaseInputSchema.safeParse({
        buyerName: form.buyerName,
        buyerEmail: null,
        buyerGstin: form.buyerGstin || null,
        buyerContactName: form.buyerContactName || null,
        buyerAddress: form.buyerAddress || null,
        supplierName: form.supplierName,
        supplierGstin: form.supplierGstin || null,
        invoiceRef: form.invoiceRef,
        poRef: form.poRef || null,
        challanRef: form.challanRef || null,
        invoiceAmountPaise: 100,
        invoiceDate: null,
        dueDate: null,
        reminderIntervalDays: 7,
      });
      const nextErrors = { invoiceAmountRupees: amountCheck.error };
      if (!partial.success) {
        for (const issue of partial.error.issues) {
          const key = issue.path[0];
          if (key && key !== 'invoiceAmountPaise' && !nextErrors[key]) {
            nextErrors[key] = issue.message;
          }
        }
      }
      setErrors(nextErrors);
      return;
    }

    const parsed = CreateCaseInputSchema.safeParse({
      buyerName: form.buyerName,
      buyerEmail: null,
      buyerGstin: form.buyerGstin || null,
      buyerContactName: form.buyerContactName || null,
      buyerAddress: form.buyerAddress || null,
      supplierName: form.supplierName,
      supplierGstin: form.supplierGstin || null,
      invoiceRef: form.invoiceRef,
      poRef: form.poRef || null,
      challanRef: form.challanRef || null,
      invoiceAmountPaise: amountCheck.paise,
      invoiceDate: null,
      dueDate: null,
      reminderIntervalDays: 7,
    });

    if (!parsed.success) {
      const nextErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'invoiceAmountPaise') {
          nextErrors.invoiceAmountRupees = issue.message;
        } else if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    if (!bypassDuplicate) {
      const dup = findDuplicateCase(existingCases, parsed.data);
      if (dup) {
        setDuplicateMatch({ existingCase: dup, validatedPayload: parsed.data });
        return;
      }
    }

    setDuplicateMatch(null);
    await onSubmit(parsed.data);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await submitValidated(false);
  }

  return (
    <form className="panel" onSubmit={handleSubmit} noValidate>
      <div className="panel__head">
        <div>
          <h2 className="panel__title">New Recovery Case</h2>
          <p className="panel__sub">
            Enter your core details (Buyer &amp; Supplier GSTINs are optional). Invoice dates populate only from extracted &amp; verified invoice fields; reminder cadence defaults to 7 days.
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
            maxLength={120}
            className="field-input"
            placeholder="e.g., Kaveri Precision Castings Pvt. Ltd."
            value={form.buyerName}
            onChange={handleChange('buyerName')}
          />
          {errors.buyerName && (
            <span className="field-error" role="alert" data-error-buyer>
              {errors.buyerName}
            </span>
          )}
          {!errors.buyerName && buyerPlausibility.unusual && (
            <span className="field-warning" role="note" data-warning-buyer>
              <AlertTriangle size={13} aria-hidden="true" />
              <span>{buyerPlausibility.message}</span>
            </span>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="supplierName">
            Supplier Company *
          </label>
          <input
            id="supplierName"
            type="text"
            maxLength={120}
            className="field-input"
            placeholder="Your MSME business name"
            value={form.supplierName}
            onChange={handleChange('supplierName')}
          />
          {errors.supplierName && (
            <span className="field-error" role="alert" data-error-supplier>
              {errors.supplierName}
            </span>
          )}
          {!errors.supplierName && supplierPlausibility.unusual && (
            <span className="field-warning" role="note" data-warning-supplier>
              <AlertTriangle size={13} aria-hidden="true" />
              <span>{supplierPlausibility.message}</span>
            </span>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="buyerGstin">
            Buyer GSTIN (optional)
          </label>
          <input
            id="buyerGstin"
            type="text"
            maxLength={24}
            className="field-input mono"
            placeholder="e.g., 15-character GSTIN"
            aria-invalid={
              buyerGstinStatus.provided && !buyerGstinStatus.valid ? 'true' : undefined
            }
            value={form.buyerGstin}
            onChange={handleChange('buyerGstin')}
          />
          {buyerGstinStatus.provided && (
            <span
              className={`gstin-status ${
                buyerGstinStatus.valid ? 'gstin-status--valid' : 'gstin-status--invalid'
              }`}
              role={buyerGstinStatus.valid ? 'status' : 'alert'}
              data-gstin-status-buyer
            >
              {buyerGstinStatus.valid ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <AlertTriangle size={13} aria-hidden="true" />
              )}
              <span>{buyerGstinStatus.statusLabel}</span>
            </span>
          )}
          {buyerGstinStatus.provided && buyerGstinStatus.valid && (
            <span className="field-hint">
              Checks 15-character format, state code, and check character only.
            </span>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="supplierGstin">
            Supplier GSTIN (optional)
          </label>
          <input
            id="supplierGstin"
            type="text"
            maxLength={24}
            className="field-input mono"
            placeholder="e.g., 15-character GSTIN"
            aria-invalid={
              supplierGstinStatus.provided && !supplierGstinStatus.valid ? 'true' : undefined
            }
            value={form.supplierGstin}
            onChange={handleChange('supplierGstin')}
          />
          {supplierGstinStatus.provided && (
            <span
              className={`gstin-status ${
                supplierGstinStatus.valid ? 'gstin-status--valid' : 'gstin-status--invalid'
              }`}
              role={supplierGstinStatus.valid ? 'status' : 'alert'}
              data-gstin-status-supplier
            >
              {supplierGstinStatus.valid ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <AlertTriangle size={13} aria-hidden="true" />
              )}
              <span>{supplierGstinStatus.statusLabel}</span>
            </span>
          )}
          {supplierGstinStatus.provided && supplierGstinStatus.valid && (
            <span className="field-hint">
              Checks 15-character format, state code, and check character only.
            </span>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="invoiceRef">
            Invoice Ref *
          </label>
          <input
            id="invoiceRef"
            type="text"
            maxLength={30}
            className="field-input mono"
            placeholder="INV-2026-0901"
            value={form.invoiceRef}
            onChange={handleChange('invoiceRef')}
          />
          {errors.invoiceRef && (
            <span className="field-error" role="alert" data-error-invoice-ref>
              {errors.invoiceRef}
            </span>
          )}
          {!errors.invoiceRef && invoiceRefPlausibility.unusual && (
            <span className="field-warning" role="note" data-warning-invoice-ref>
              <AlertTriangle size={13} aria-hidden="true" />
              <span>{invoiceRefPlausibility.message}</span>
            </span>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="invoiceAmountRupees">
            Claimed Amount (₹ INR) *
          </label>
          <input
            id="invoiceAmountRupees"
            type="text"
            inputMode="decimal"
            maxLength={28}
            className="field-input mono"
            placeholder="200000 or 2,00,000.00"
            value={form.invoiceAmountRupees}
            onChange={handleChange('invoiceAmountRupees')}
          />
          <span className="field-hint mono">
            {parsedPaise !== null
              ? `Stored as ${parsedPaise} integer paise (${formatINR(parsedPaise)})`
              : 'Parsed deterministically to integer paise (max ₹100 crore)'}
          </span>
          {errors.invoiceAmountRupees && (
            <span className="field-error" role="alert" data-error-amount>
              {errors.invoiceAmountRupees}
            </span>
          )}
        </div>
      </div>

      <details data-optional-details-section>
        <summary
          className="field-label"
          style={{ cursor: 'pointer', userSelect: 'none', padding: '4px 0' }}
        >
          Additional References, Contact &amp; Address (optional)
        </summary>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="field-group">
            <label className="field-label" htmlFor="poRef">
              Purchase Order Ref (optional)
            </label>
            <input
              id="poRef"
              type="text"
              maxLength={30}
              className="field-input mono"
              placeholder="e.g., PO-2026-409"
              aria-invalid={
                errors.poRef || (poRefStatus.provided && !poRefStatus.valid) ? 'true' : undefined
              }
              value={form.poRef}
              onChange={handleChange('poRef')}
            />
            {(errors.poRef || (poRefStatus.provided && !poRefStatus.valid)) && (
              <span className="field-error" role="alert" data-error-po-ref>
                {errors.poRef || poRefStatus.error}
              </span>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="challanRef">
              Delivery Challan Ref (optional)
            </label>
            <input
              id="challanRef"
              type="text"
              maxLength={30}
              className="field-input mono"
              placeholder="e.g., DC-2026-108"
              aria-invalid={
                errors.challanRef || (challanRefStatus.provided && !challanRefStatus.valid)
                  ? 'true'
                  : undefined
              }
              value={form.challanRef}
              onChange={handleChange('challanRef')}
            />
            {(errors.challanRef || (challanRefStatus.provided && !challanRefStatus.valid)) && (
              <span className="field-error" role="alert" data-error-challan-ref>
                {errors.challanRef || challanRefStatus.error}
              </span>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="buyerContactName">
              Buyer Contact Name (optional)
            </label>
            <input
              id="buyerContactName"
              type="text"
              maxLength={80}
              className="field-input"
              placeholder="e.g., R. K. Nair or Accounts Desk"
              aria-invalid={
                errors.buyerContactName ||
                (buyerContactStatus.provided && !buyerContactStatus.valid)
                  ? 'true'
                  : undefined
              }
              value={form.buyerContactName}
              onChange={handleChange('buyerContactName')}
            />
            {(errors.buyerContactName ||
              (buyerContactStatus.provided && !buyerContactStatus.valid)) && (
              <span className="field-error" role="alert" data-error-buyer-contact>
                {errors.buyerContactName || buyerContactStatus.error}
              </span>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="buyerAddress">
              Buyer Business Address (optional)
            </label>
            <input
              id="buyerAddress"
              type="text"
              maxLength={300}
              className="field-input"
              placeholder="e.g., Plot 4, Electronic City, Bengaluru"
              aria-invalid={
                errors.buyerAddress || (buyerAddressStatus.provided && !buyerAddressStatus.valid)
                  ? 'true'
                  : undefined
              }
              value={form.buyerAddress}
              onChange={handleChange('buyerAddress')}
            />
            {(errors.buyerAddress || (buyerAddressStatus.provided && !buyerAddressStatus.valid)) && (
              <span className="field-error" role="alert" data-error-buyer-address>
                {errors.buyerAddress || buyerAddressStatus.error}
              </span>
            )}
          </div>
        </div>
      </details>

      {duplicateMatch && (
        <div
          className="panel panel--amber"
          role="alert"
          data-duplicate-case-warning
          style={{ padding: 12, gap: 10 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
            <span style={{ fontSize: 13 }}>
              A case with the same buyer, supplier, and invoice reference already exists (
              <strong>{duplicateMatch.existingCase.title}</strong>).
            </span>
          </div>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn--amber btn--compact"
              data-open-existing-case
              onClick={() => onOpenExisting?.(duplicateMatch.existingCase.id)}
            >
              Open existing case
            </button>
            <button
              type="button"
              className="btn btn--primary btn--compact"
              data-create-anyway
              onClick={async () => {
                const payload = duplicateMatch.validatedPayload;
                setDuplicateMatch(null);
                await onSubmit(payload);
              }}
            >
              Create anyway
            </button>
          </div>
        </div>
      )}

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
