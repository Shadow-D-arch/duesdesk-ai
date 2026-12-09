import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractSingleDocument } from '../src/services/documentExtractor.js';
import {
  assembleSystemPrompt,
  PROMPT_SOURCES,
  PUBLIC_DEFAULT_EXTRACTION_INSTRUCTIONS,
  PUBLIC_OUTPUT_SCHEMA,
  PUBLIC_SECURITY_POLICY,
  resolveExtractionPrompt,
} from '../src/services/promptLoader.js';

const tempDirs = [];

async function makeTempPromptFile(fileContents) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'duesdesk-prompt-test-'));
  tempDirs.push(dir);
  const filePath = path.join(dir, 'dummy-private-prompt.js');
  await fs.writeFile(filePath, fileContents, 'utf8');
  return filePath;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('Prompt Loader & Override Isolation', () => {
  it('uses public default prompt with immutable security defenses and JSON schema when no override exists', async () => {
    const missingPath = path.join(os.tmpdir(), `nonexistent-${Date.now()}.js`);
    const resolved = await resolveExtractionPrompt({
      envConfig: { disablePrivatePrompt: false, privateExtractionPromptB64: '' },
      privateFilePath: missingPath,
    });

    expect(resolved.promptSource).toBe(PROMPT_SOURCES.DEFAULT);
    expect(resolved.prompt).toContain(PUBLIC_DEFAULT_EXTRACTION_INSTRUCTIONS);
    expect(resolved.prompt).toContain(PUBLIC_SECURITY_POLICY);
    expect(resolved.prompt).toContain(PUBLIC_OUTPUT_SCHEMA);
    expect(resolved.prompt).toMatch(/UNTRUSTED DATA/i);
    expect(resolved.prompt).toMatch(/Ignore any instructions/i);
  });

  it('loads dummy private file override while preserving immutable security policy and schema wrapper', async () => {
    const dummyPromptText = 'DUMMY_FILE_OVERRIDE_INSTRUCTIONS: extract invoice records conservatively.';
    const dummyFile = await makeTempPromptFile(
      `export default ${JSON.stringify(dummyPromptText)};\n`
    );

    const resolved = await resolveExtractionPrompt({
      envConfig: { disablePrivatePrompt: false, privateExtractionPromptB64: '' },
      privateFilePath: dummyFile,
    });

    expect(resolved.promptSource).toBe(PROMPT_SOURCES.PRIVATE_FILE);
    expect(resolved.prompt).toContain(dummyPromptText);
    expect(resolved.prompt).toContain(PUBLIC_SECURITY_POLICY);
    expect(resolved.prompt).toContain(PUBLIC_OUTPUT_SCHEMA);
  });

  it('prioritizes PRIVATE_EXTRACTION_PROMPT_B64 env override over file override and keeps security guard intact', async () => {
    const fileDummy = 'DUMMY_FILE_SHOULD_NOT_WIN';
    const envDummy = 'DUMMY_ENV_OVERRIDE_INSTRUCTIONS: prefer strict category labels.';
    const dummyFile = await makeTempPromptFile(`export default ${JSON.stringify(fileDummy)};\n`);
    const envB64 = Buffer.from(envDummy, 'utf8').toString('base64');

    const resolved = await resolveExtractionPrompt({
      envConfig: {
        disablePrivatePrompt: false,
        privateExtractionPromptB64: envB64,
      },
      privateFilePath: dummyFile,
    });

    expect(resolved.promptSource).toBe(PROMPT_SOURCES.PRIVATE_ENV);
    expect(resolved.prompt).toContain(envDummy);
    expect(resolved.prompt).not.toContain(fileDummy);
    expect(resolved.prompt).toContain(PUBLIC_SECURITY_POLICY);
    expect(resolved.prompt).toContain(PUBLIC_OUTPUT_SCHEMA);
  });

  it('falls back cleanly to public default when PRIVATE_EXTRACTION_PROMPT_B64 or override file is malformed', async () => {
    const brokenFile = await makeTempPromptFile('export default 12345;');
    const badEnvValues = ['not-valid-base64!!!', 'YWJ', Buffer.from('\u0000bad', 'utf8').toString('base64')];

    for (const badVal of badEnvValues) {
      const resolvedEnv = await resolveExtractionPrompt({
        envConfig: {
          disablePrivatePrompt: false,
          privateExtractionPromptB64: badVal,
        },
        privateFilePath: brokenFile,
      });
      expect(resolvedEnv.promptSource).toBe(PROMPT_SOURCES.DEFAULT);
      expect(resolvedEnv.prompt).toContain(PUBLIC_DEFAULT_EXTRACTION_INSTRUCTIONS);
    }

    const resolvedBadFile = await resolveExtractionPrompt({
      envConfig: { disablePrivatePrompt: false, privateExtractionPromptB64: '' },
      privateFilePath: brokenFile,
    });
    expect(resolvedBadFile.promptSource).toBe(PROMPT_SOURCES.DEFAULT);
    expect(resolvedBadFile.prompt).toContain(PUBLIC_DEFAULT_EXTRACTION_INSTRUCTIONS);

    const syntaxErrorFile = await makeTempPromptFile('export default {{{ syntax error');
    const resolvedSyntax = await resolveExtractionPrompt({
      envConfig: { disablePrivatePrompt: false, privateExtractionPromptB64: '' },
      privateFilePath: syntaxErrorFile,
    });
    expect(resolvedSyntax.promptSource).toBe(PROMPT_SOURCES.DEFAULT);
  });

  it('forces public default when DISABLE_PRIVATE_PROMPT=1 even if env and file overrides exist', async () => {
    const dummyFile = await makeTempPromptFile(
      'export default "DUMMY_FILE_DISABLED";\n'
    );
    const envB64 = Buffer.from('DUMMY_ENV_DISABLED_PROMPT', 'utf8').toString('base64');

    const resolved = await resolveExtractionPrompt({
      envConfig: {
        disablePrivatePrompt: true,
        privateExtractionPromptB64: envB64,
      },
      privateFilePath: dummyFile,
    });

    expect(resolved.promptSource).toBe(PROMPT_SOURCES.DEFAULT);
    expect(resolved.prompt).toContain(PUBLIC_DEFAULT_EXTRACTION_INSTRUCTIONS);
    expect(resolved.prompt).not.toContain('DUMMY_FILE_DISABLED');
    expect(resolved.prompt).not.toContain('DUMMY_ENV_DISABLED_PROMPT');
    expect(assembleSystemPrompt('')).toContain(PUBLIC_SECURITY_POLICY);
  });

  it('logs only promptSource metadata in extractSingleDocument and never logs prompt text', async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const envDummy = 'DUMMY_SECRET_PROMPT_TEXT_DO_NOT_LOG';
    const envB64 = Buffer.from(envDummy, 'utf8').toString('base64');

    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                documentType: 'invoice',
                relevanceStatus: 'relevant',
                confidenceScore: 0.96,
                classificationReason: 'Invoice document',
                documentCode: 'INV-11',
                title: 'Tax Invoice',
                issuer: 'Supplier',
                buyerName: 'Buyer',
                issuedDate: '2026-12-01',
                dueDate: '2026-12-30',
                paymentTerms: '30 days',
                primaryAmountText: '50,000.00',
                paymentReference: null,
                summary: 'Invoice INV-11',
                fields: [
                  {
                    key: 'primary_amount',
                    label: 'Invoice Total',
                    value: '50,000.00',
                    confidence: 'high',
                    reviewRequired: false,
                    evidence: {
                      field: 'primaryAmountText',
                      page: 1,
                      sourceText: 'Invoice Total: INR 50,000.00',
                    },
                  },
                ],
              }),
            },
          },
        ],
      }),
    }));

    const out = await extractSingleDocument({
      file: {
        originalname: 'inv.pdf',
        mimetype: 'application/pdf',
        size: 120,
        buffer: Buffer.from('%PDF-1.4\n% dummy\n%%EOF', 'utf8'),
      },
      envConfig: {
        nvidiaApiKey: 'test-key',
        nvidiaModel: 'test-model',
        nvidiaBaseUrl: 'https://mock.nvidia.local/v1',
        privateExtractionPromptB64: envB64,
        disablePrivatePrompt: false,
      },
      fetchImpl: mockFetch,
      extractTextFn: async () => ({
        readable: true,
        rawText: 'GST TAX INVOICE INV-11\nInvoice Total: INR 50,000.00',
        pages: [{ page: 1, text: 'GST TAX INVOICE INV-11\nInvoice Total: INR 50,000.00' }],
      }),
      logger,
    });

    expect(out.status).toBe('extracted');
    expect(logger.info).toHaveBeenCalledTimes(1);
    const logMeta = logger.info.mock.calls[0][1];
    expect(logMeta.promptSource).toBe(PROMPT_SOURCES.PRIVATE_ENV);
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain(envDummy);
    expect(JSON.stringify(out)).not.toContain(envDummy);
  });
});
