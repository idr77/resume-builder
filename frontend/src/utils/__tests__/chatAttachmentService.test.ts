import { afterEach, describe, expect, it, vi } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import {
  AttachmentProcessingError,
  DEFAULT_IMAGE_MAX_DIMENSION,
  ECO_ATTACHMENT_TEXT_MAX_CHARS,
  MAX_ATTACHMENT_RAW_BYTES,
  cleanAndCompactExtractedText,
  compressAttachmentImage,
  computeResizedDimensions,
  formatFileSize,
  processChatAttachment,
  validateAttachmentFile,
} from '../chatAttachmentService';

function makeFile(content: Uint8Array | string, name: string, type: string): File {
  const bytes = typeof content === 'string' ? strToU8(content) : content;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], name, { type });
}

/**
 * Builds a minimal valid single-page PDF containing the provided ASCII text.
 */
function buildMinimalPdf(text: string): Uint8Array {
  const safeText = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 12 Tf 72 720 Td (${safeText}) Tj ET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return strToU8(pdf);
}

describe('chatAttachmentService (US-F25)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects invalid file formats with INVALID_FORMAT error', async () => {
    const invalidFiles = [
      makeFile('binary', 'malware.exe', 'application/x-msdownload'),
      makeFile('legacy word', 'offre.doc', 'application/msword'),
      makeFile('archive', 'bundle.zip', 'application/zip'),
      makeFile('<svg></svg>', 'diagram.svg', 'image/svg+xml'),
      makeFile('GIF89a', 'anim.gif', 'image/gif'),
      makeFile('noext', 'README', ''),
    ];

    for (const file of invalidFiles) {
      await expect(processChatAttachment(file, { language: 'fr' })).rejects.toMatchObject({
        name: 'AttachmentProcessingError',
        code: 'INVALID_FORMAT',
      });
    }
  });

  it('rejects oversized files exceeding the configurable limit with FILE_TOO_LARGE', async () => {
    const oversizedPseudoFile = {
      name: 'huge-offer.pdf',
      type: 'application/pdf',
      size: MAX_ATTACHMENT_RAW_BYTES + 1024,
    };

    expect(() => validateAttachmentFile(oversizedPseudoFile, { language: 'fr' })).toThrowError(
      AttachmentProcessingError
    );

    try {
      validateAttachmentFile(oversizedPseudoFile, { language: 'en' });
    } catch (err: unknown) {
      expect(err).toBeInstanceOf(AttachmentProcessingError);
      expect((err as AttachmentProcessingError).code).toBe('FILE_TOO_LARGE');
      expect((err as AttachmentProcessingError).message).toContain('exceeds');
    }

    // Custom lower limit
    const smallFile = makeFile('x'.repeat(2048), 'offre.txt', 'text/plain');
    await expect(
      processChatAttachment(smallFile, { maxFileBytes: 1024, language: 'fr' })
    ).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    });
  });

  it('rejects empty files with EMPTY_FILE error', async () => {
    const emptyTxt = makeFile('', 'vide.txt', 'text/plain');
    await expect(processChatAttachment(emptyTxt, { language: 'fr' })).rejects.toMatchObject({
      code: 'EMPTY_FILE',
    });

    const whitespaceMd = makeFile('   \n\n  \t ', 'blank.md', 'text/markdown');
    await expect(processChatAttachment(whitespaceMd, { language: 'en' })).rejects.toMatchObject({
      code: 'EMPTY_FILE',
    });
  });

  it('cleans text, removes consecutive & boilerplate repetitions, and reduces size', async () => {
    const repeatedHeader = 'Acme Recruitment Confidential Offer Header 2026';
    const rawContent = [
      repeatedHeader,
      'Page 1 / 3',
      'Poste :   Architecte   Cloud   Senior   ',
      'Poste :   Architecte   Cloud   Senior   ',
      '',
      '',
      '',
      'Stack : TypeScript, React, Kubernetes, Terraform.',
      'Page 2 / 3',
      repeatedHeader,
      'Mission : Concevoir des architectures scalables et résilientes.',
      '',
      'Mission : Concevoir des architectures scalables et résilientes.',
      repeatedHeader,
      'Page 3 / 3',
    ].join('\r\n');

    const file = makeFile(rawContent, 'offre-cloud.md', '');
    const result = await processChatAttachment(file, { language: 'fr', ecoMode: true });

    expect(result.kind).toBe('document');
    expect(result.extension).toBe('md');
    expect(result.processedBytes).toBeLessThan(result.originalBytes);
    expect(result.extractedText).toBeDefined();
    expect(result.extractedText).toContain('Poste : Architecte Cloud Senior');
    expect(result.extractedText).toContain('Stack : TypeScript, React, Kubernetes, Terraform.');
    expect(result.extractedText).not.toContain('Page 1 / 3');
    // Repeated header should appear only once
    expect(result.extractedText!.split(repeatedHeader).length - 1).toBe(1);
    // Repeated mission paragraph should appear only once
    expect(
      result.extractedText!.split('Mission : Concevoir des architectures scalables et résilientes.').length - 1
    ).toBe(1);
  });

  it('enforces configurable character ceiling with truncation marker', async () => {
    const sentences = Array.from(
      { length: 40 },
      (_, idx) => `Compétence requise #${idx + 1} : maîtrise de Kubernetes et Go en production.`
    ).join('\n');

    const capped = cleanAndCompactExtractedText(sentences, { maxChars: 250, language: 'fr' });
    expect(capped.truncated).toBe(true);
    expect(capped.text.length).toBeLessThanOrEqual(250);
    expect(capped.text).toContain('tronqué');

    const file = makeFile(sentences, 'long-offer.txt', 'text/plain');
    const processed = await processChatAttachment(file, {
      maxTextChars: 300,
      language: 'en',
    });
    expect(processed.truncated).toBe(true);
    expect(processed.extractedChars).toBeLessThanOrEqual(300);
    expect(processed.extractedText!.length).toBeLessThanOrEqual(300);
    expect(processed.extractedText).toContain('truncated');

    // Eco mode default cap is respected when maxTextChars is omitted
    const veryLong = Array.from(
      { length: 200 },
      (_, idx) => `Ligne unique numéro ${idx + 1} détaillant des responsabilités techniques variées.`
    ).join('\n');
    const ecoProcessed = await processChatAttachment(makeFile(veryLong, 'huge.txt', 'text/plain'), {
      ecoMode: true,
    });
    expect(ecoProcessed.extractedChars).toBeLessThanOrEqual(ECO_ATTACHMENT_TEXT_MAX_CHARS);
    expect(ecoProcessed.truncated).toBe(true);
  });

  it('extracts and cleans text from real DOCX archives', async () => {
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>Offre Staff Engineer &amp; Cloud</w:t></w:r></w:p>
          <w:p><w:r><w:t>Entreprise : NovaTech Paris</w:t></w:r></w:p>
          <w:p><w:r><w:t>Entreprise : NovaTech Paris</w:t></w:r></w:p>
          <w:p><w:r><w:t>Compétences : Java 25, Spring Boot, PostgreSQL</w:t></w:r></w:p>
        </w:body>
      </w:document>`;

    const docxBytes = zipSync({
      'word/document.xml': strToU8(docXml),
    });

    const docxFile = makeFile(
      docxBytes,
      'fiche-poste.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );

    const processed = await processChatAttachment(docxFile, { language: 'fr' });
    expect(processed.kind).toBe('document');
    expect(processed.extension).toBe('docx');
    expect(processed.extractedText).toContain('Offre Staff Engineer & Cloud');
    expect(processed.extractedText).toContain('Compétences : Java 25, Spring Boot, PostgreSQL');
    expect(processed.extractedText!.split('Entreprise : NovaTech Paris').length - 1).toBe(1);
  });

  it('extracts and cleans text from real PDF documents and rejects corrupt PDFs', async () => {
    const pdfBytes = buildMinimalPdf('Offre Lead TypeScript React Paris 85k');
    const pdfFile = makeFile(pdfBytes, 'annonce.pdf', 'application/pdf');

    const processed = await processChatAttachment(pdfFile, { language: 'fr' });
    expect(processed.kind).toBe('document');
    expect(processed.extension).toBe('pdf');
    expect(processed.extractedText).toContain('Offre Lead TypeScript React Paris 85k');

    const badPdf = makeFile('NOT A REAL PDF FILE', 'broken.pdf', 'application/pdf');
    await expect(processChatAttachment(badPdf, { language: 'fr' })).rejects.toMatchObject({
      code: 'EXTRACTION_FAILED',
    });
  });

  it('resizes images to ~1024-1280px and compresses to JPEG/WebP with size reduction', async () => {
    expect(DEFAULT_IMAGE_MAX_DIMENSION).toBeGreaterThanOrEqual(1024);
    expect(DEFAULT_IMAGE_MAX_DIMENSION).toBeLessThanOrEqual(1280);

    expect(computeResizedDimensions(2560, 1440, 1200)).toEqual({ width: 1200, height: 675 });
    expect(computeResizedDimensions(1600, 3200, 1200)).toEqual({ width: 600, height: 1200 });
    expect(computeResizedDimensions(800, 600, 1200)).toEqual({ width: 800, height: 600 });

    // Stub FileReader, Image and Canvas to exercise compressAttachmentImage directly
    const smallJpegBase64 = 'aGVsbG8taW1hZ2UtY29tcHJlc3NlZC1ieXRlcw==';
    const canvasMock = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({
        fillStyle: '',
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      })),
      toDataURL: vi.fn((mime: string) => `data:${mime};base64,${smallJpegBase64}`),
    };

    class MockFileReader {
      result: string | null = null;
      onload: ((ev: { target: { result: string } }) => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.result = 'data:image/png;base64,AAAA';
        this.onload?.({ target: { result: this.result } });
      }
    }

    class MockImage {
      width = 2400;
      height = 1600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        this.onload?.();
      }
    }

    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal('Image', MockImage);
    vi.stubGlobal('document', {
      createElement: vi.fn(() => canvasMock),
    });

    const largeRawPng = new Uint8Array(250_000).fill(7);
    const pngFile = makeFile(largeRawPng, 'offre-screenshot.png', 'image/png');

    const compressed = await compressAttachmentImage(pngFile, {
      maxDimension: 1200,
      quality: 0.8,
      format: 'image/webp',
    });

    expect(compressed.width).toBe(1200);
    expect(compressed.height).toBe(800);
    expect(compressed.mimeType).toBe('image/webp');
    expect(compressed.compressedBytes).toBeLessThan(pngFile.size);
    expect(canvasMock.toDataURL).toHaveBeenCalledWith('image/webp', 0.8);

    const attached = await processChatAttachment(pngFile, {
      language: 'fr',
      maxImageDimension: 1280,
      imageFormat: 'image/jpeg',
    });

    expect(attached.kind).toBe('image');
    expect(attached.mimeType).toBe('image/jpeg');
    expect(attached.width).toBe(1280);
    expect(attached.height).toBe(853);
    expect(attached.processedBytes).toBeLessThan(attached.originalBytes);
    expect(attached.base64Data).toBe(smallJpegBase64);
    expect(formatFileSize(attached.originalBytes, 'fr')).toContain('Ko');
  });
});
