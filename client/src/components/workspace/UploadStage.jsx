import { useRef, useState } from 'react';
import { Download, FileUp, Play, Sparkles, Trash2 } from 'lucide-react';
import { DOCUMENT_TYPES } from '@shared/constants/caseStatuses.js';
import { formatINR } from '@shared/constants/money.js';
import { EmeraldDataStream } from '../desk-view/EmeraldDataStream.jsx';

const PDF_MAX_BYTES = 5 * 1024 * 1024;
const PDF_MAX_FILES = 6;

function validatePdfFile(file) {
  const nameLower = String(file.name || '').toLowerCase();
  const isPdfExt = nameLower.endsWith('.pdf');
  const isPdfMime = !file.type || file.type === 'application/pdf';

  if (!isPdfExt || !isPdfMime) {
    return `Rejected "${file.name}": only PDF files (.pdf, application/pdf) are accepted.`;
  }
  if (file.size > PDF_MAX_BYTES) {
    return `Rejected "${file.name}": exceeds maximum size limit of 5 MB.`;
  }
  if (file.size === 0) {
    return `Rejected "${file.name}": file appears empty (0 bytes).`;
  }
  return null;
}

function statusChipForDoc(status) {
  switch (status) {
    case 'uploading':
    case 'extracting':
      return { cls: 'status-chip--awaiting', label: status };
    case 'extracted':
      return { cls: 'status-chip--paid', label: 'extracted' };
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
  extracting = false,
  extractError = '',
  extractionRunNonce = 0,
  prefersReduced = false,
  onAddFiles,
  onChangeDocType,
  onRemoveDoc,
  onLoadDemoDocs,
  onUseSyntheticDocs,
  onRunExtraction,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploadErrors, setUploadErrors] = useState([]);
  const [selectedUploadType, setSelectedUploadType] = useState('invoice');

  const stagedFileCount = Object.keys(inMemoryFiles || {}).length;

  function handleIncomingFileList(fileList) {
    const errors = [];
    const incoming = Array.from(fileList || []);
    const accepted = [];

    const existingCount = (caseRecord.documents || []).length;
    if (existingCount + incoming.length > PDF_MAX_FILES) {
      errors.push(`Maximum ${PDF_MAX_FILES} PDF documents allowed per extraction batch.`);
    }

    for (const file of incoming.slice(0, Math.max(0, PDF_MAX_FILES - existingCount))) {
      const err = validatePdfFile(file);
      if (err) {
        errors.push(err);
      } else {
        accepted.push({
          file,
          type: selectedUploadType,
          sizeBytes: file.size,
          mimeType: 'application/pdf',
          name: file.name,
        });
      }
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
          <h2 className="panel__title" id="upload-stage-heading">
            1. Upload &amp; Extract PDF Evidence
          </h2>
          <p className="panel__sub">
            Accepts digital text PDFs only (max 5 MB per file, max 6 files). Uploaded bytes stay in Express memory and are never written to disk.
          </p>
        </div>

        <div className="btn-group">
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
          <button
            type="button"
            className="btn btn--compact"
            disabled={extracting}
            onClick={onUseSyntheticDocs}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Use synthetic case</span>
          </button>
          <button
            type="button"
            className="btn btn--primary btn--compact"
            data-run-extraction
            disabled={stagedFileCount === 0 || extracting}
            onClick={onRunExtraction}
          >
            <Play size={14} aria-hidden="true" />
            <span>{extracting ? 'Extracting…' : 'Extract Documents'}</span>
          </button>
        </div>
      </div>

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
        <button
          type="button"
          className="btn btn--compact"
          disabled={extracting}
          onClick={() => inputRef.current?.click()}
        >
          Browse PDFs
        </button>
      </div>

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
            No PDFs uploaded yet. Drop PDF files above, click &quot;Load demo documents&quot;, or &quot;Use synthetic case&quot;.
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
                      value={doc.type}
                      onChange={(e) => onChangeDocType(doc.id, e.target.value)}
                    >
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
    </section>
  );
}
