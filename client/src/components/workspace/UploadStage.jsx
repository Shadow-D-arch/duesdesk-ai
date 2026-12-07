import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  FileUp,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DOCUMENT_TYPES } from '@shared/constants/caseStatuses.js';
import {
  isIrrelevantDocumentRecord,
  isUncertainDocumentRecord,
} from '@shared/constants/documentRelevance.js';
import { formatINR } from '@shared/constants/money.js';
import {
  hasPdfHeaderBytes,
  MAX_PDF_FILE_BYTES,
  MAX_PDF_FILES_COUNT,
  sanitizeDisplayFileName,
} from '@shared/schemas/inputValidation.js';
import { getDocumentRelevanceMeta } from '../../utils/extractionStatus.js';
import { EmeraldDataStream } from '../desk-view/EmeraldDataStream.jsx';

async function computeFileHashHex(file) {
  const buf = await file.arrayBuffer();
  const view = new Uint8Array(buf);
  const isPdfSignature = hasPdfHeaderBytes(view);

  let sha256Hex = null;
  try {
    if (typeof crypto !== 'undefined' && crypto?.subtle?.digest) {
      const digest = await crypto.subtle.digest('SHA-256', buf);
      sha256Hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    sha256Hex = null;
  }

  if (!sha256Hex) {
    // Fallback deterministic fingerprint if crypto.subtle unavailable in restricted non-HTTPS origins
    let hash = 2166136261;
    for (let i = 0; i < view.length; i += 1) {
      hash ^= view[i];
      hash = Math.imul(hash, 16777619);
    }
    sha256Hex = `fnv-${view.length}-${(hash >>> 0).toString(16)}`;
  }

  return { isPdfSignature, sha256Hex };
}

function statusChipForDoc(status) {
  switch (status) {
    case 'uploading':
    case 'extracting':
      return { cls: 'status-chip--awaiting', label: status };
    case 'extracted':
      return { cls: 'status-chip--paid', label: 'extracted' };
    case 'irrelevant':
      return { cls: 'status-chip--followup', label: 'not relevant' };
    case 'uncertain_needs_review':
      return { cls: 'status-chip--review', label: 'review required' };
    case 'needs_review':
    case 'unreadable_needs_manual_entry':
      return {
        cls: 'status-chip--review',
        label: status === 'needs_review' ? 'needs review' : 'unreadable (manual entry)',
      };
    case 'error':
      return { cls: 'status-chip--followup', label: 'error' };
    default:
      return { cls: 'status-chip--uploaded', label: 'ready' };
  }
}

export function UploadStage({
  caseRecord,
  inMemoryFiles,
  inMemoryFileHashes = {},
  extracting = false,
  extractError = '',
  extractionRunNonce = 0,
  prefersReduced = false,
  devMode = false,
  stageHeadingRef = null,
  onAddFiles,
  onChangeDocType,
  onRemoveDoc,
  onLoadDemoDocs,
  onUseSyntheticDocs,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [selectedUploadType, setSelectedUploadType] = useState('invoice');
  const [uploadExpanded, setUploadExpanded] = useState(false);

  const docs = caseRecord.documents || [];
  const extractedDocsCount = docs.filter(
    (d) =>
      d.extractStatus &&
      d.extractStatus !== 'ready' &&
      d.extractStatus !== 'uploading'
  ).length;
  const hasExtractedDocs =
    (caseRecord.extractedFields || []).length > 0 || extractedDocsCount > 0;
  const showDropzoneControls = !hasExtractedDocs || uploadExpanded;

  async function handleIncomingFileList(fileList) {
    const errors = [];
    const incoming = Array.from(fileList || []);
    const accepted = [];

    const existingDocs = caseRecord.documents || [];
    const existingCount = existingDocs.length;
    if (existingCount + incoming.length > MAX_PDF_FILES_COUNT) {
      errors.push(
        `Maximum ${MAX_PDF_FILES_COUNT} PDF documents allowed per case (currently ${existingCount}).`
      );
    }

    const seenNameSizes = new Set(
      existingDocs.map(
        (d) => `${String(d.fileName || '').toLowerCase()}::${d.sizeBytes ?? -1}`
      )
    );
    const seenHashes = new Set(Object.values(inMemoryFileHashes || {}).filter(Boolean));

    const slotsRemaining = Math.max(0, MAX_PDF_FILES_COUNT - existingCount);
    for (const file of incoming.slice(0, slotsRemaining)) {
      const displayName = sanitizeDisplayFileName(file.name);
      const extOk = String(file.name || '').toLowerCase().endsWith('.pdf');
      const mimeOk = !file.type || file.type === 'application/pdf';

      if (!extOk || !mimeOk) {
        errors.push(
          `Rejected "${displayName}": only PDF files (.pdf, application/pdf) are accepted.`
        );
        continue;
      }
      if (file.size === 0) {
        errors.push(`Rejected "${displayName}": file is empty (0 bytes).`);
        continue;
      }
      if (file.size > MAX_PDF_FILE_BYTES) {
        errors.push(
          `Rejected "${displayName}": exceeds maximum size limit of 5 MB.`
        );
        continue;
      }

      const nameSizeKey = `${displayName.toLowerCase()}::${file.size}`;
      if (seenNameSizes.has(nameSizeKey)) {
        errors.push(
          `Rejected "${displayName}": duplicate file (same filename and size already attached).`
        );
        continue;
      }

      const { isPdfSignature, sha256Hex } = await computeFileHashHex(file);
      if (!isPdfSignature) {
        errors.push(
          `Rejected "${displayName}": invalid file contents (%PDF header bytes missing — renamed files are rejected).`
        );
        continue;
      }
      if (seenHashes.has(sha256Hex)) {
        errors.push(
          `Rejected "${displayName}": duplicate file content matches an already attached PDF.`
        );
        continue;
      }

      seenNameSizes.add(nameSizeKey);
      seenHashes.add(sha256Hex);
      accepted.push({
        file,
        type: selectedUploadType,
        sizeBytes: file.size,
        mimeType: 'application/pdf',
        name: displayName,
        sha256Hex,
      });
    }

    setUploadErrors(errors);
    if (accepted.length > 0) {
      onAddFiles(accepted);
    }
  }

  return (
    <section
      className="panel stage-reveal"
      style={{ position: 'relative', overflow: 'hidden' }}
      aria-labelledby="upload-stage-heading"
    >
      <EmeraldDataStream
        runNonce={extractionRunNonce}
        prefersReduced={prefersReduced}
      />

      <div className="panel__head" style={{ position: 'relative', zIndex: 4 }}>
        <div>
          <h2
            className="panel__title"
            id="upload-stage-heading"
            ref={stageHeadingRef}
            tabIndex={-1}
          >
            1. Upload &amp; Extract PDF Evidence
          </h2>
          <p className="panel__sub">
            Accepts digital text PDFs only (max 5 MB per file, max 6 files). Uploaded bytes stay in Express memory and are never written to disk.
          </p>
        </div>

        {devMode && (
          <div className="btn-group">
            <button
              type="button"
              className="btn btn--compact"
              data-dev-synthetic-docs
              disabled={extracting}
              onClick={onUseSyntheticDocs}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>Use synthetic case</span>
            </button>
          </div>
        )}
      </div>

      {hasExtractedDocs && (
        <div
          className="recon-check-card"
          data-upload-compact-summary
          style={{
            position: 'relative',
            zIndex: 4,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong style={{ fontSize: 13.5 }}>
              {docs.length} document{docs.length === 1 ? '' : 's'} extracted
            </strong>
            <div className="field-hint">
              Continue to Extract below or expand the uploader to add or replace PDF files.
            </div>
          </div>
          <button
            type="button"
            className="btn btn--compact"
            data-upload-expand-btn
            aria-expanded={uploadExpanded}
            onClick={() => setUploadExpanded((prev) => !prev)}
          >
            <FileUp size={13} aria-hidden="true" />
            <span>{uploadExpanded ? 'Hide uploader' : 'Add or replace documents'}</span>
          </button>
        </div>
      )}

      {showDropzoneControls && (
        <>
          <div style={{ position: 'relative', zIndex: 4, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label htmlFor="upload-doc-type" className="field-label">
              Default document tag:
            </label>
            <select
              id="upload-doc-type"
              className="field-select"
              style={{ width: 'auto', minWidth: 210 }}
              value={selectedUploadType}
              onChange={(e) => setSelectedUploadType(e.target.value)}
            >
              {DOCUMENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div
            className={`dropzone${dragging ? ' dropzone--active' : ''}`}
            data-upload-dropzone
            style={{ position: 'relative', zIndex: 4 }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleIncomingFileList(e.dataTransfer.files);
            }}
          >
            <FileUp size={24} color="var(--dd-teal)" aria-hidden="true" />
            <div>
              <strong>Drag &amp; drop text PDFs here (up to 6 files, 5 MB each)</strong>
              <p className="field-hint">
                Or browse local PDFs · Redacts PII/bank IDs before NVIDIA extraction · Verifies verbatim source quotes
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,application/pdf"
              className="sr-only"
              aria-label="Choose PDF evidence documents"
              onChange={(e) => {
                handleIncomingFileList(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--compact"
                disabled={extracting}
                onClick={() => inputRef.current?.click()}
              >
                Browse PDFs
              </button>
              <button
                type="button"
                className="btn btn--compact"
                data-load-demo-docs
                disabled={extracting}
                onClick={() => onLoadDemoDocs('case-b')}
              >
                <Download size={14} aria-hidden="true" />
                <span>Load demo documents</span>
              </button>
            </div>
          </div>
        </>
      )}

      {(uploadErrors.length > 0 || extractError) && (
        <div className="panel panel--danger" role="alert" style={{ position: 'relative', zIndex: 4, padding: 12 }}>
          {extractError && <div className="field-error">{extractError}</div>}
          {uploadErrors.map((err) => (
            <div key={err} className="field-error">
              {err}
            </div>
          ))}
        </div>
      )}

      <div style={{ position: 'relative', zIndex: 4 }}>
        <h3 className="field-label" style={{ marginBottom: 8 }}>
          Case Evidence Files ({caseRecord.documents.length})
        </h3>
        {caseRecord.documents.length === 0 ? (
          <p className="field-hint">
            No PDFs uploaded yet. Drop PDF files above or click &quot;Load demo documents&quot;.
          </p>
        ) : (
          <ul className="doc-grid-list">
            {caseRecord.documents.map((doc) => {
              const hasMemoryBlob = Boolean(inMemoryFiles[doc.id]);
              const docStatus = doc.extractStatus || (doc.verified ? 'extracted' : 'needs_review');
              const statusMeta = statusChipForDoc(docStatus);

              return (
                <li
                  key={doc.id}
                  data-upload-doc={doc.fileName}
                  className={`doc-row${!doc.verified ? ' doc-row--exception' : ''}`}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong className="mono">{doc.code}</strong>
                      <span>{doc.title}</span>
                      <span className={`status-chip ${statusMeta.cls}`}>
                        {statusMeta.label}
                      </span>
                      {doc.extractionLabel && (
                        <span
                          data-extraction-badge={doc.fileName}
                          className={`status-chip ${
                            doc.extractionMode === 'ai_extraction'
                              ? 'status-chip--paid'
                              : 'status-chip--review'
                          }`}
                        >
                          {doc.extractionLabel}
                        </span>
                      )}
                      {hasMemoryBlob && !doc.extractionMode && (
                        <span className="status-chip status-chip--uploaded">
                          PDF staged in memory
                        </span>
                      )}
                    </div>
                    <div className="field-hint">
                      File: {doc.fileName}
                      {doc.sizeBytes ? ` (${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB)` : ''}
                      {' · '}
                      Amount:{' '}
                      <span className="mono">
                        {doc.extractedAmountPaise !== null
                          ? formatINR(doc.extractedAmountPaise)
                          : 'Unset'}
                      </span>
                      {doc.extractError ? ` · Error: ${doc.extractError}` : ''}
                    </div>
                  </div>

                  <div className="btn-group">
                    <label htmlFor={`tag-${doc.id}`} className="sr-only">
                      Document type for {doc.fileName}
                    </label>
                    <select
                      id={`tag-${doc.id}`}
                      className="field-select"
                      style={{ width: 'auto', minHeight: 30, padding: '2px 8px', fontSize: 12 }}
                      value={
                        isIrrelevantDocumentRecord(doc) || isUncertainDocumentRecord(doc)
                          ? ''
                          : doc.type
                      }
                      disabled={isIrrelevantDocumentRecord(doc)}
                      onChange={(e) => onChangeDocType(doc.id, e.target.value)}
                    >
                      {(isIrrelevantDocumentRecord(doc) || isUncertainDocumentRecord(doc)) && (
                        <option value="" disabled>
                          {isIrrelevantDocumentRecord(doc)
                            ? 'Irrelevant (rejected)'
                            : 'Select category to confirm...'}
                        </option>
                      )}
                      {DOCUMENT_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn--danger btn--compact"
                      aria-label={`Remove ${doc.code}`}
                      disabled={extracting}
                      onClick={() => onRemoveDoc(doc.id)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {caseRecord.documents.some(
        (d) => d.extractStatus && d.extractStatus !== 'ready' && d.extractStatus !== 'uploading'
      ) && (
        <div style={{ position: 'relative', zIndex: 4, display: 'grid', gap: 10 }} data-upload-relevance-list>
          <h3 className="field-label" style={{ marginBottom: 0 }}>
            Document Relevance Validation
          </h3>
          {caseRecord.documents
            .filter(
              (d) =>
                d.extractStatus &&
                d.extractStatus !== 'ready' &&
                d.extractStatus !== 'uploading' &&
                d.extractStatus !== 'error'
            )
            .map((doc) => {
              const rel = getDocumentRelevanceMeta(doc);
              if (!rel) return null;

              if (rel.status === 'irrelevant') {
                return (
                  <div
                    key={`rel-${doc.id}`}
                    className="panel panel--danger"
                    role="alert"
                    data-doc-relevance="irrelevant"
                    data-doc-file={doc.fileName}
                    style={{ padding: 13, gap: 8 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FileWarning size={16} color="var(--dd-danger-soft)" aria-hidden="true" />
                        <strong style={{ fontSize: 13.5, color: 'var(--dd-danger-soft)' }}>
                          {rel.heading}
                        </strong>
                        <span className="field-hint mono">({doc.fileName})</span>
                      </div>
                      <span className="status-chip status-chip--followup">Rejected from verification</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13 }}>{rel.message}</p>
                    {rel.reason && (
                      <div className="field-hint">{rel.reason}</div>
                    )}
                    <div className="field-hint">
                      <strong>Please upload one of the following:</strong>
                      <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                        {rel.supportedCategories.map((catLabel) => (
                          <li key={catLabel}>{catLabel}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--compact"
                        data-upload-another-btn={doc.fileName}
                        onClick={() => {
                          setUploadExpanded(true);
                          setTimeout(() => inputRef.current?.click(), 20);
                        }}
                      >
                        <FileUp size={13} aria-hidden="true" />
                        <span>Upload another document</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger btn--compact"
                        onClick={() => onRemoveDoc(doc.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>Remove rejected file</span>
                      </button>
                    </div>
                  </div>
                );
              }

              if (rel.status === 'uncertain') {
                return (
                  <div
                    key={`rel-${doc.id}`}
                    className="panel panel--amber"
                    role="status"
                    data-doc-relevance="uncertain"
                    data-doc-file={doc.fileName}
                    style={{ padding: 13, gap: 8 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <AlertTriangle size={16} color="#FFB020" aria-hidden="true" />
                        <strong style={{ fontSize: 13.5, color: 'var(--dd-amber-soft)' }}>
                          {rel.heading}
                        </strong>
                        <span className="field-hint mono">({doc.fileName})</span>
                      </div>
                      <span className="status-chip status-chip--review">Manual review</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13 }}>{rel.message}</p>
                    {rel.reason && <div className="field-hint">{rel.reason}</div>}
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--compact"
                        onClick={() => {
                          setUploadExpanded(true);
                          setTimeout(() => inputRef.current?.click(), 20);
                        }}
                      >
                        <FileUp size={13} aria-hidden="true" />
                        <span>Replace document</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger btn--compact"
                        onClick={() => onRemoveDoc(doc.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={`rel-${doc.id}`}
                  className="recon-check-card"
                  data-doc-relevance="relevant"
                  data-doc-file={doc.fileName}
                  style={{ padding: '10px 12px', gap: 4 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <CheckCircle2 size={14} color="var(--dd-emerald)" aria-hidden="true" />
                      <strong className="mono" style={{ fontSize: 12.5 }}>{rel.heading}</strong>
                      <span className="field-hint mono">({doc.fileName})</span>
                    </div>
                    <span className="status-chip status-chip--paid">{rel.statusLine}</span>
                  </div>
                  <div className="field-hint">{rel.message}</div>
                </div>
              );
            })}
        </div>
      )}
    </section>
  );
}
