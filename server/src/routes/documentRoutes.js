import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import {
  hasPdfHeaderBytes,
  MAX_PDF_FILE_BYTES,
  MAX_PDF_FILES_COUNT,
  sanitizeDisplayFileName,
} from '../../../shared/schemas/inputValidation.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  extractDocumentBatch,
  extractPdfTextFromBuffer,
} from '../services/documentExtractor.js';
import { enrichExtractedDocumentsWithGstins } from '../services/gstinExtractor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEMO_DOCS_ROOT = path.resolve(__dirname, '../../../demo-documents');

const MAX_FILE_BYTES = MAX_PDF_FILE_BYTES;
const MAX_FILES = MAX_PDF_FILES_COUNT;

// Hard-coded allow-list of demo document files (zero path joining of user input)
const DEMO_DOCUMENT_ALLOWLIST = {
  'case-b': {
    'purchase-order.pdf': path.resolve(DEMO_DOCS_ROOT, 'case-b/purchase-order.pdf'),
    'invoice.pdf': path.resolve(DEMO_DOCS_ROOT, 'case-b/invoice.pdf'),
    'delivery-challan.pdf': path.resolve(DEMO_DOCS_ROOT, 'case-b/delivery-challan.pdf'),
    'payment-proof.pdf': path.resolve(DEMO_DOCS_ROOT, 'case-b/payment-proof.pdf'),
  },
  'case-c': {
    'invoice.pdf': path.resolve(DEMO_DOCS_ROOT, 'case-c/invoice.pdf'),
  },
};

export function hasPdfMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  return buffer.subarray(0, 4).toString('ascii') === '%PDF';
}

export function createDocumentRouter({
  envConfig = env,
  fetchImpl = globalThis.fetch,
  extractTextFn,
  logger = console,
  disableRateLimit = false,
} = {}) {
  const router = express.Router();

  const extractLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => disableRateLimit,
    handler: (_req, res) => {
      res.status(429).json({
        status: 'error',
        message: 'Too many document extraction requests. Please wait a minute and retry.',
      });
    },
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_FILE_BYTES,
      files: MAX_FILES,
    },
    fileFilter: (_req, file, cb) => {
      const safeName = sanitizeDisplayFileName(file.originalname);
      const isPdfMime = file.mimetype === 'application/pdf';
      const isPdfExt = String(file.originalname || '')
        .toLowerCase()
        .endsWith('.pdf');
      if (!isPdfMime || !isPdfExt) {
        const err = new Error(`Rejected "${safeName}": only PDF files are allowed.`);
        err.statusCode = 400;
        return cb(err);
      }
      return cb(null, true);
    },
  });

  const handleUpload = (req, res, next) => {
    upload.array('files', MAX_FILES)(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError) {
        const msg =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Uploaded file exceeds the 5 MB maximum limit.'
            : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
              ? 'Maximum 6 PDF files may be uploaded per extraction request.'
              : err.message;
        return res.status(400).json({ status: 'error', message: msg });
      }
      return res.status(err.statusCode || 400).json({
        status: 'error',
        message: err.message || 'Invalid file upload.',
      });
    });
  };

  router.post(
    '/documents/extract',
    extractLimiter,
    (req, res, next) => {
      req.setTimeout?.(120000);
      res.setTimeout?.(120000);
      next();
    },
    handleUpload,
    asyncHandler(async (req, res) => {
      const files = req.files || [];
      if (files.length === 0) {
        return res.status(400).json({
          status: 'error',
          message: 'Please attach at least one PDF file in the "files" field.',
        });
      }

      const seenNameSizes = new Set();
      const seenHashes = new Set();
      const sanitizedFiles = [];

      for (const file of files) {
        const safeName = sanitizeDisplayFileName(file.originalname);
        if (!file.buffer || file.buffer.length === 0 || file.size === 0) {
          return res.status(400).json({
            status: 'error',
            message: `Rejected "${safeName}": uploaded PDF file is empty (0 bytes).`,
          });
        }
        if (!hasPdfMagicBytes(file.buffer)) {
          return res.status(400).json({
            status: 'error',
            message: `Rejected "${safeName}": invalid PDF header (%PDF magic bytes missing).`,
          });
        }
        const nameSizeKey = `${safeName.toLowerCase()}::${file.buffer.length}`;
        const sha256Hex = crypto
          .createHash('sha256')
          .update(file.buffer)
          .digest('hex');
        if (seenNameSizes.has(nameSizeKey) || seenHashes.has(sha256Hex)) {
          return res.status(400).json({
            status: 'error',
            message: `Rejected "${safeName}": duplicate PDF file detected in upload batch.`,
          });
        }
        seenNameSizes.add(nameSizeKey);
        seenHashes.add(sha256Hex);
        sanitizedFiles.push({
          ...file,
          originalname: safeName,
        });
      }

      const rawDocuments = await extractDocumentBatch({
        files: sanitizedFiles,
        envConfig,
        fetchImpl,
        extractTextFn,
        logger,
        concurrency: 2,
      });

      const documents = await enrichExtractedDocumentsWithGstins({
        documents: rawDocuments,
        files: sanitizedFiles,
        extractTextFn: extractTextFn || extractPdfTextFromBuffer,
      });

      const tooManyPagesDoc = documents.find(
        (d) => d.status === 'error' && d.errorCode === 'PDF_TOO_MANY_PAGES'
      );
      if (tooManyPagesDoc) {
        return res.status(400).json({
          status: 'error',
          message: tooManyPagesDoc.error,
          documents,
        });
      }

      const allUnconfigured =
        documents.length > 0 &&
        documents.every(
          (d) => d.status === 'error' && d.errorCode === 'NVIDIA_NOT_CONFIGURED'
        );

      if (allUnconfigured) {
        return res.status(503).json({
          status: 'error',
          message: 'NVIDIA extraction not configured',
          documents,
        });
      }

      return res.json({
        status: 'ok',
        documents,
      });
    })
  );

  router.get(
    '/demo-documents/:caseKey/:fileName',
    asyncHandler(async (req, res) => {
      const { caseKey, fileName } = req.params;
      if (
        !Object.hasOwn(DEMO_DOCUMENT_ALLOWLIST, caseKey) ||
        !Object.hasOwn(DEMO_DOCUMENT_ALLOWLIST[caseKey], fileName)
      ) {
        return res.status(404).json({
          status: 'error',
          message: 'Demo document not found.',
        });
      }

      const targetPath = DEMO_DOCUMENT_ALLOWLIST[caseKey][fileName];
      try {
        const pdfBytes = await fs.readFile(targetPath);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        return res.send(pdfBytes);
      } catch {
        return res.status(404).json({
          status: 'error',
          message: 'Demo document file has not been generated yet.',
        });
      }
    })
  );

  return router;
}

export default createDocumentRouter();
