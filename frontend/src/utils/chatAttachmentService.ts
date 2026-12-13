import { unzipSync } from 'fflate';
import type { Language } from '../types/resume';

export const MAX_ATTACHMENT_RAW_BYTES = 8 * 1024 * 1024; // 8 MB
export const DEFAULT_ATTACHMENT_TEXT_MAX_CHARS = 6000;
export const ECO_ATTACHMENT_TEXT_MAX_CHARS = 4500;
export const DEFAULT_IMAGE_MAX_DIMENSION = 1200; // 1024-1280 px range
export const DEFAULT_IMAGE_QUALITY = 0.8;
export const DEFAULT_IMAGE_FORMAT: 'image/jpeg' | 'image/webp' = 'image/jpeg';
export const MAX_ATTACHMENTS_PER_MESSAGE = 3;

export const SUPPORTED_DOCUMENT_EXTENSIONS = ['pdf', 'docx', 'txt', 'md'] as const;
export const SUPPORTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export const CHAT_ATTACHMENT_ACCEPT =
  '.pdf,.docx,.txt,.md,image/jpeg,image/png,image/webp';

export type AttachmentKind = 'document' | 'image';

export type AttachmentErrorCode =
  | 'INVALID_FORMAT'
  | 'FILE_TOO_LARGE'
  | 'EMPTY_FILE'
  | 'EXTRACTION_FAILED'
  | 'TOO_MANY_ATTACHMENTS';

export class AttachmentProcessingError extends Error {
  readonly code: AttachmentErrorCode;

  constructor(code: AttachmentErrorCode, message: string) {
    super(message);
    this.name = 'AttachmentProcessingError';
    this.code = code;
  }
}

export interface CompressedImageResult {
  dataUrl: string;
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/webp';
  width: number;
  height: number;
  compressedBytes: number;
}

export interface ProcessChatAttachmentOptions {
  language?: Language;
  ecoMode?: boolean;
  maxFileBytes?: number;
  maxTextChars?: number;
  maxImageDimension?: number;
  imageQuality?: number;
  imageFormat?: 'image/jpeg' | 'image/webp';
  /** Optional dependency injection for unit tests */
  pdfExtractor?: (buffer: ArrayBuffer) => Promise<string>;
  imageCompressor?: (
    file: File,
    opts: {
      maxDimension: number;
      quality: number;
      format: 'image/jpeg' | 'image/webp';
    }
  ) => Promise<CompressedImageResult>;
}

export interface ProcessedChatAttachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  extension: string;
  mimeType: string;
  originalBytes: number;
  processedBytes: number;
  /** Cleaned, deduplicated and capped text for documents */
  extractedText?: string;
  originalTextChars?: number;
  extractedChars?: number;
  truncated?: boolean;
  /** Transient image preview and payload for current turn only */
  dataUrl?: string;
  base64Data?: string;
  width?: number;
  height?: number;
  summary: string;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  md: 'text/markdown',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const ALLOWED_DOCUMENT_MIMES = new Set<string>([
  'application/pdf',
  'application/x-pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
]);

const ALLOWED_IMAGE_MIMES = new Set<string>([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

/**
 * Formats byte count into a readable string in FR or EN (e.g. `42,5 Ko` / `42.5 KB`).
 */
export function formatFileSize(bytes: number, language: Language = 'fr'): string {
  const safeBytes = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const isFr = language !== 'en';
  if (safeBytes < 1024) {
    return `${Math.round(safeBytes)} ${isFr ? 'o' : 'B'}`;
  }
  if (safeBytes < 1024 * 1024) {
    const kb = (safeBytes / 1024).toFixed(safeBytes >= 100 * 1024 ? 0 : 1);
    return `${isFr ? kb.replace('.', ',') : kb} ${isFr ? 'Ko' : 'KB'}`;
  }
  const mb = (safeBytes / (1024 * 1024)).toFixed(2);
  return `${isFr ? mb.replace('.', ',') : mb} ${isFr ? 'Mo' : 'MB'}`;
}

export function getFileExtension(fileName: string): string {
  const cleanName = (fileName || '').trim();
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === cleanName.length - 1) {
    return '';
  }
  return cleanName.slice(lastDot + 1).toLowerCase();
}

/**
 * Validates file format, emptiness and raw byte limit before extraction/compression.
 */
export function validateAttachmentFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  options: { language?: Language; maxFileBytes?: number } = {}
): { kind: AttachmentKind; extension: string; resolvedMimeType: string } {
  const language: Language = options.language === 'en' ? 'en' : 'fr';
  const isFr = language !== 'en';
  const maxFileBytes = options.maxFileBytes ?? MAX_ATTACHMENT_RAW_BYTES;

  const ext = getFileExtension(file.name);
  const rawMime = (file.type || '').trim().toLowerCase().split(';')[0];

  const isDocExt = (SUPPORTED_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext);
  const isImgExt = (SUPPORTED_IMAGE_EXTENSIONS as readonly string[]).includes(ext);
  const isDocMime = ALLOWED_DOCUMENT_MIMES.has(rawMime);
  const isImgMime = ALLOWED_IMAGE_MIMES.has(rawMime);

  let kind: AttachmentKind | null = null;

  if (isDocExt) {
    // Reject if browser gave an explicit conflicting non-document MIME (e.g. application/zip)
    if (rawMime && !isDocMime && rawMime !== 'application/octet-stream') {
      kind = null;
    } else {
      kind = 'document';
    }
  } else if (isImgExt) {
    if (rawMime && !isImgMime) {
      kind = null;
    } else {
      kind = 'image';
    }
  } else if (!ext && isDocMime) {
    kind = 'document';
  } else if (!ext && isImgMime) {
    kind = 'image';
  }

  if (!kind) {
    throw new AttachmentProcessingError(
      'INVALID_FORMAT',
      isFr
        ? `Format non supporté (« ${file.name} »). Formats acceptés : PDF, DOCX, TXT, MD, JPG, PNG, WebP.`
        : `Unsupported format ("${file.name}"). Accepted formats: PDF, DOCX, TXT, MD, JPG, PNG, WebP.`
    );
  }

  if (!file.size || file.size <= 0) {
    throw new AttachmentProcessingError(
      'EMPTY_FILE',
      isFr
        ? `Le fichier « ${file.name} » est vide.`
        : `The file "${file.name}" is empty.`
    );
  }

  if (file.size > maxFileBytes) {
    throw new AttachmentProcessingError(
      'FILE_TOO_LARGE',
      isFr
        ? `Le fichier « ${file.name} » (${formatFileSize(file.size, 'fr')}) dépasse la limite autorisée de ${formatFileSize(maxFileBytes, 'fr')}.`
        : `The file "${file.name}" (${formatFileSize(file.size, 'en')}) exceeds the ${formatFileSize(maxFileBytes, 'en')} limit.`
    );
  }

  const normalizedExt =
    ext ||
    (rawMime === 'application/pdf'
      ? 'pdf'
      : rawMime.includes('wordprocessingml')
      ? 'docx'
      : rawMime === 'text/markdown' || rawMime === 'text/x-markdown'
      ? 'md'
      : rawMime === 'text/plain'
      ? 'txt'
      : rawMime === 'image/png'
      ? 'png'
      : rawMime === 'image/webp'
      ? 'webp'
      : 'jpg');

  const resolvedMimeType =
    rawMime && rawMime !== 'application/octet-stream'
      ? rawMime === 'image/jpg'
        ? 'image/jpeg'
        : rawMime
      : MIME_BY_EXTENSION[normalizedExt] || 'application/octet-stream';

  return { kind, extension: normalizedExt, resolvedMimeType };
}

/**
 * Decodes common XML entities used inside DOCX `word/document.xml`.
 */
function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Extracts readable text from a DOCX buffer by unzipping `word/document.xml`.
 */
export function extractTextFromDocxBuffer(buffer: ArrayBuffer): string {
  const entries = unzipSync(new Uint8Array(buffer));
  const docBytes = entries['word/document.xml'];
  if (!docBytes || docBytes.length === 0) {
    throw new Error('Missing word/document.xml in DOCX archive.');
  }

  const xml = new TextDecoder('utf-8').decode(docBytes);

  // Convert structural Word XML markers into line breaks/tabs before stripping tags
  const withBreaks = xml
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ');

  // Remove all remaining XML tags
  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(stripped);
}

interface PdfJsLike {
  GlobalWorkerOptions?: { workerSrc: string };
  getDocument: (params: {
    data: Uint8Array;
    useWorkerFetch?: boolean;
    isEvalSupported?: boolean;
    verbosity?: number;
  }) => {
    promise: Promise<{
      numPages: number;
      getPage: (pageNumber: number) => Promise<{
        getTextContent: () => Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }>;
      }>;
      destroy?: () => Promise<void> | void;
    }>;
    destroy?: () => Promise<void> | void;
  };
}

function stripControlCharacters(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    // Keep tab (9), newline (10), carriage return (13), and printable chars >= 32 (except DEL 127)
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) {
      out += input[i];
    }
  }
  return out;
}

/**
 * Extracts text from a PDF ArrayBuffer using lazy-loaded `pdfjs-dist`.
 */
export async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<string> {
  const nodeProcess = (globalThis as { process?: { versions?: { node?: string } } }).process;
  const isNodeEnv =
    typeof window === 'undefined' ||
    (Boolean(nodeProcess?.versions?.node) && typeof document === 'undefined');

  const pdfjsLib = (
    isNodeEnv
      ? await import('pdfjs-dist/legacy/build/pdf.mjs')
      : await import('pdfjs-dist')
  ) as unknown as PdfJsLike;

  if (!isNodeEnv && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    verbosity: 0,
  });

  const pdf = await loadingTask.promise;
  try {
    const pageTexts: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';

      for (const item of textContent.items as Array<{ str?: string; hasEOL?: boolean }>) {
        const str = item?.str ?? '';
        if (str) {
          currentLine += (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
        }
        if (item?.hasEOL) {
          lines.push(currentLine.trim());
          currentLine = '';
        }
      }
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      pageTexts.push(lines.join('\n'));
    }
    return pageTexts.join('\n\n');
  } finally {
    if (typeof pdf?.destroy === 'function') {
      await pdf.destroy();
    } else if (typeof loadingTask?.destroy === 'function') {
      await loadingTask.destroy();
    }
  }
}

/**
 * Cleans extracted document text, removes consecutive and boilerplate repetitions,
 * and caps the result strictly to `maxChars`.
 */
export function cleanAndCompactExtractedText(
  rawText: string,
  options: { maxChars?: number; language?: Language } = {}
): { text: string; originalChars: number; truncated: boolean } {
  const language: Language = options.language === 'en' ? 'en' : 'fr';
  const maxChars = Math.max(
    40,
    options.maxChars ?? DEFAULT_ATTACHMENT_TEXT_MAX_CHARS
  );
  const originalChars = (rawText || '').length;

  if (!rawText) {
    return { text: '', originalChars: 0, truncated: false };
  }

  // 1. Normalize line endings, non-breaking spaces, control chars & horizontal whitespace
  const normalizedLines = stripControlCharacters(rawText)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim());

  // Count line occurrences across the document to remove repeated headers/footers/boilerplate
  const lineFrequency = new Map<string, number>();
  for (const line of normalizedLines) {
    if (!line) continue;
    const key = line.toLowerCase();
    lineFrequency.set(key, (lineFrequency.get(key) ?? 0) + 1);
  }

  const seenSignificantLines = new Set<string>();
  const dedupedLines: string[] = [];
  let prevLineKey = '';
  let consecutiveBlanks = 0;

  for (const line of normalizedLines) {
    if (!line) {
      if (dedupedLines.length > 0 && consecutiveBlanks === 0) {
        dedupedLines.push('');
        consecutiveBlanks += 1;
      }
      prevLineKey = '';
      continue;
    }

    consecutiveBlanks = 0;
    const key = line.toLowerCase();

    // Remove consecutive identical lines
    if (key === prevLineKey) {
      continue;
    }

    // Remove repeated pagination artifacts like "Page 1 / 4" or repeated boilerplate lines
    const isPagination = /^page\s*\d+(\s*(\/|sur|of)\s*\d+)?$/i.test(line);
    const freq = lineFrequency.get(key) ?? 1;
    const isRepeatedBoilerplate =
      (line.length >= 15 && freq >= 2) ||
      (line.length >= 6 && freq >= 3) ||
      (isPagination && freq >= 1);

    if (isRepeatedBoilerplate) {
      if (seenSignificantLines.has(key)) {
        continue;
      }
      seenSignificantLines.add(key);
      // Skip bare pagination markers completely if there's other content
      if (isPagination) {
        continue;
      }
    }

    dedupedLines.push(line);
    prevLineKey = key;
  }

  let cleaned = dedupedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // Deduplicate repeated multi-line paragraph blocks
  const paragraphs = cleaned.split('\n\n');
  const seenParagraphs = new Set<string>();
  const uniqueParagraphs: string[] = [];
  for (const para of paragraphs) {
    const key = para.toLowerCase().trim();
    if (!key) continue;
    if (key.length >= 24 && seenParagraphs.has(key)) {
      continue;
    }
    seenParagraphs.add(key);
    uniqueParagraphs.push(para);
  }
  cleaned = uniqueParagraphs.join('\n\n').trim();

  if (cleaned.length <= maxChars) {
    return { text: cleaned, originalChars, truncated: false };
  }

  const suffix =
    language === 'en'
      ? `… [truncated: ${cleaned.length} chars]`
      : `… [tronqué : ${cleaned.length} car.]`;

  if (maxChars <= suffix.length + 10) {
    return {
      text: cleaned.slice(0, maxChars),
      originalChars,
      truncated: true,
    };
  }

  const targetLen = maxChars - suffix.length;
  let slice = cleaned.slice(0, targetLen);
  const lastBreak = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));
  if (lastBreak > targetLen * 0.6) {
    slice = slice.slice(0, lastBreak);
  }

  const finalResult = `${slice.trimEnd()}${suffix}`;
  return {
    text: finalResult.length <= maxChars ? finalResult : finalResult.slice(0, maxChars),
    originalChars,
    truncated: true,
  };
}

/**
 * Computes proportional resized dimensions so the longest edge does not exceed `maxDimension`.
 */
export function computeResizedDimensions(
  width: number,
  height: number,
  maxDimension: number = DEFAULT_IMAGE_MAX_DIMENSION
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: maxDimension, height: maxDimension };
  }
  if (width <= maxDimension && height <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  if (width >= height) {
    return {
      width: maxDimension,
      height: Math.max(1, Math.round((height * maxDimension) / width)),
    };
  }
  return {
    width: Math.max(1, Math.round((width * maxDimension) / height)),
    height: maxDimension,
  };
}

/**
 * Calculates raw byte size of a base64-encoded payload.
 */
export function estimateBase64Bytes(base64Data: string): number {
  const clean = base64Data.replace(/\s+/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

/**
 * Resizes an image to ~1024-1280px (default 1200px) and compresses it to JPEG or WebP.
 */
export async function compressAttachmentImage(
  file: File,
  options: {
    maxDimension?: number;
    quality?: number;
    format?: 'image/jpeg' | 'image/webp';
  } = {}
): Promise<CompressedImageResult> {
  const maxDimension = options.maxDimension ?? DEFAULT_IMAGE_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_IMAGE_QUALITY;
  const preferredFormat = options.format ?? DEFAULT_IMAGE_FORMAT;

  const srcDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        resolve(event.target.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode image for compression.'));
    image.src = srcDataUrl;
  });

  const { width, height } = computeResizedDimensions(img.width, img.height, maxDimension);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for image compression.');
  }

  // Fill white background before JPEG export so transparent PNG screenshots stay readable
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let finalMime: 'image/jpeg' | 'image/webp' = preferredFormat;
  let outputDataUrl = canvas.toDataURL(preferredFormat, quality);

  // Some browsers fall back to image/png if WebP encoding is unsupported
  if (preferredFormat === 'image/webp' && !outputDataUrl.startsWith('data:image/webp')) {
    finalMime = 'image/jpeg';
    outputDataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  const commaIndex = outputDataUrl.indexOf(',');
  const base64Data = commaIndex !== -1 ? outputDataUrl.slice(commaIndex + 1) : outputDataUrl;
  const compressedBytes = estimateBase64Bytes(base64Data);

  return {
    dataUrl: outputDataUrl,
    base64Data,
    mimeType: finalMime,
    width,
    height,
    compressedBytes,
  };
}

/**
 * Validates, extracts/cleans/truncates (PDF, DOCX, TXT, MD) or resizes/compresses (images)
 * a chat attachment before sending to the AI assistant.
 */
export async function processChatAttachment(
  file: File,
  options: ProcessChatAttachmentOptions = {}
): Promise<ProcessedChatAttachment> {
  const language: Language = options.language === 'en' ? 'en' : 'fr';
  const isFr = language !== 'en';
  const ecoMode = options.ecoMode ?? true;
  const maxTextChars =
    options.maxTextChars ??
    (ecoMode ? ECO_ATTACHMENT_TEXT_MAX_CHARS : DEFAULT_ATTACHMENT_TEXT_MAX_CHARS);

  const { kind, extension, resolvedMimeType } = validateAttachmentFile(file, {
    language,
    maxFileBytes: options.maxFileBytes,
  });

  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (kind === 'image') {
    const compressFn = options.imageCompressor ?? compressAttachmentImage;
    try {
      const compressed = await compressFn(file, {
        maxDimension: options.maxImageDimension ?? DEFAULT_IMAGE_MAX_DIMENSION,
        quality: options.imageQuality ?? DEFAULT_IMAGE_QUALITY,
        format: options.imageFormat ?? DEFAULT_IMAGE_FORMAT,
      });

      const summary = isFr
        ? `[Image jointe : ${file.name} (${compressed.width}×${compressed.height} px, ${formatFileSize(compressed.compressedBytes, 'fr')})]`
        : `[Attached image: ${file.name} (${compressed.width}×${compressed.height} px, ${formatFileSize(compressed.compressedBytes, 'en')})]`;

      return {
        id,
        name: file.name,
        kind: 'image',
        extension,
        mimeType: compressed.mimeType,
        originalBytes: file.size,
        processedBytes: compressed.compressedBytes,
        dataUrl: compressed.dataUrl,
        base64Data: compressed.base64Data,
        width: compressed.width,
        height: compressed.height,
        summary,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'format corrompu';
      const msgEn = err instanceof Error ? err.message : 'corrupted image';
      throw new AttachmentProcessingError(
        'EXTRACTION_FAILED',
        isFr
          ? `Impossible de compresser l’image « ${file.name} » (${msg}).`
          : `Could not compress image "${file.name}" (${msgEn}).`
      );
    }
  }

  // Document extraction (txt, md, docx, pdf)
  let rawText = '';
  try {
    const buffer = await file.arrayBuffer();
    if (extension === 'txt' || extension === 'md') {
      rawText = new TextDecoder('utf-8').decode(buffer);
    } else if (extension === 'docx') {
      rawText = extractTextFromDocxBuffer(buffer);
    } else if (extension === 'pdf') {
      const pdfFn = options.pdfExtractor ?? extractTextFromPdfBuffer;
      rawText = await pdfFn(buffer);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'fichier illisible';
    const msgEn = err instanceof Error ? err.message : 'unreadable file';
    throw new AttachmentProcessingError(
      'EXTRACTION_FAILED',
      isFr
        ? `Impossible d’extraire le texte de « ${file.name} » (${msg}).`
        : `Could not extract text from "${file.name}" (${msgEn}).`
    );
  }

  const compacted = cleanAndCompactExtractedText(rawText, {
    maxChars: maxTextChars,
    language,
  });

  if (!compacted.text) {
    throw new AttachmentProcessingError(
      'EMPTY_FILE',
      isFr
        ? `Aucun texte exploitable n’a été détecté dans « ${file.name} ».`
        : `No readable text was found in "${file.name}".`
    );
  }

  const processedBytes = new TextEncoder().encode(compacted.text).byteLength;
  const summary = isFr
    ? `[Document joint : ${file.name} (${extension.toUpperCase()}, ${formatFileSize(file.size, 'fr')} → ${compacted.text.length} car.)]`
    : `[Attached document: ${file.name} (${extension.toUpperCase()}, ${formatFileSize(file.size, 'en')} → ${compacted.text.length} chars)]`;

  return {
    id,
    name: file.name,
    kind: 'document',
    extension,
    mimeType: resolvedMimeType,
    originalBytes: file.size,
    processedBytes,
    extractedText: compacted.text,
    originalTextChars: compacted.originalChars,
    extractedChars: compacted.text.length,
    truncated: compacted.truncated,
    summary,
  };
}
