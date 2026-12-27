// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { strToU8, zipSync } from 'fflate';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { readDocx, type DocxBlock, type DocxRun } from './docx-engine';

export type PdfPageSizePreset = 'a4' | 'letter';

const MAX_DOC_TEXT_CHARS = 5_000_000;

const PAGE_DIMS: Record<PdfPageSizePreset, { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

/** Normalize common Unicode punctuation to WinAnsi-safe ASCII for pdf-lib StandardFonts. */
export function sanitizePdfText(text: string): string {
  const normalized = text
    .replaceAll('\u2018', "'")
    .replaceAll('\u2019', "'")
    .replaceAll('\u201C', '"')
    .replaceAll('\u201D', '"')
    .replaceAll('\u2013', '-')
    .replaceAll('\u2014', '-')
    .replaceAll('\u2026', '...')
    .replaceAll('\u2022', '-')
    .replaceAll('\u00A0', ' ')
    .replaceAll('\r', '');

  let out = '';
  for (const ch of normalized) {
    const code = ch.charCodeAt(0);
    if (code === 9 || (code >= 0x20 && code <= 0x7e) || (code >= 0xa1 && code <= 0xff)) {
      out += ch;
    }
  }
  return out;
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function decodeBasicEntities(text: string): string {
  return text
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
}

function parseInlineMarkdown(line: string): DocxRun[] {
  const runs: DocxRun[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ text: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push({ text: token.slice(1, -1), italic: true });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push({ text: token.slice(1, -1), code: true });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < line.length) {
    runs.push({ text: line.slice(lastIndex) });
  }
  return runs.length > 0 ? runs : [{ text: line }];
}

export function markdownToBlocks(markdown: string): DocxBlock[] {
  if (markdown.length > MAX_DOC_TEXT_CHARS) {
    throw new Error('Input Markdown exceeds maximum supported size (5 MB).');
  }
  const blocks: DocxBlock[] = [];
  const lines = markdown.replaceAll('\r\n', '\n').replaceAll('\r', '\n').split('\n');
  let inCodeFence = false;
  let codeBuffer: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      if (inCodeFence) {
        if (codeBuffer.length > 0) {
          blocks.push({
            type: 'paragraph',
            runs: [{ text: codeBuffer.join('\n'), code: true }],
          });
          codeBuffer = [];
        }
        inCodeFence = false;
      } else {
        inCodeFence = true;
      }
      continue;
    }

    if (inCodeFence) {
      codeBuffer.push(rawLine);
      continue;
    }

    if (!trimmed || /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(6, Math.max(1, headingMatch[1]!.length)) as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({ type: 'heading', level, runs: parseInlineMarkdown(headingMatch[2]!.trim()) });
      continue;
    }

    const bulletMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      blocks.push({
        type: 'list-item',
        ordered: false,
        level: 0,
        runs: parseInlineMarkdown(bulletMatch[1]!.trim()),
      });
      continue;
    }

    const orderedMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      blocks.push({
        type: 'list-item',
        ordered: true,
        level: 0,
        runs: parseInlineMarkdown(orderedMatch[1]!.trim()),
      });
      continue;
    }

    if (trimmed.startsWith('>')) {
      blocks.push({
        type: 'paragraph',
        runs: parseInlineMarkdown(trimmed.replace(/^>\s*/, '')),
      });
      continue;
    }

    blocks.push({ type: 'paragraph', runs: parseInlineMarkdown(trimmed) });
  }

  if (codeBuffer.length > 0) {
    blocks.push({ type: 'paragraph', runs: [{ text: codeBuffer.join('\n'), code: true }] });
  }

  return blocks;
}

function stripDelimited(input: string, openMarker: string, closeMarker: string): string {
  const lower = input.toLowerCase();
  const openLower = openMarker.toLowerCase();
  const closeLower = closeMarker.toLowerCase();
  let out = '';
  let pos = 0;

  while (pos < input.length) {
    const start = lower.indexOf(openLower, pos);
    if (start === -1) {
      out += input.slice(pos);
      break;
    }
    out += input.slice(pos, start);
    const end = lower.indexOf(closeLower, start + openLower.length);
    if (end === -1) {
      // Unclosed comment/block: drop the remainder in O(N).
      break;
    }
    pos = end + closeLower.length;
  }
  return out;
}

function isTagNameBoundary(ch: string | undefined): boolean {
  return ch === undefined || ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

function stripTagBlocks(input: string, tagName: string): string {
  const lower = input.toLowerCase();
  const openToken = `<${tagName.toLowerCase()}`;
  const closeToken = `</${tagName.toLowerCase()}`;
  let out = '';
  let pos = 0;

  while (pos < input.length) {
    const start = lower.indexOf(openToken, pos);
    if (start === -1) {
      out += input.slice(pos);
      break;
    }
    if (!isTagNameBoundary(lower[start + openToken.length])) {
      out += input.slice(pos, start + openToken.length);
      pos = start + openToken.length;
      continue;
    }
    out += input.slice(pos, start);
    const openEnd = lower.indexOf('>', start + openToken.length);
    if (openEnd === -1) break;
    if (lower[openEnd - 1] === '/') {
      pos = openEnd + 1;
      continue;
    }
    let closeStart = lower.indexOf(closeToken, openEnd + 1);
    while (closeStart !== -1 && !isTagNameBoundary(lower[closeStart + closeToken.length])) {
      closeStart = lower.indexOf(closeToken, closeStart + closeToken.length);
    }
    if (closeStart === -1) {
      // Unclosed dangerous block: drop the remainder in O(N).
      break;
    }
    const closeEnd = lower.indexOf('>', closeStart + closeToken.length);
    if (closeEnd === -1) break;
    pos = closeEnd + 1;
  }
  return out;
}

function extractTagInnerContents(input: string, tagNames: ReadonlySet<string>): Array<{ tag: string; inner: string }> {
  const lower = input.toLowerCase();
  const results: Array<{ tag: string; inner: string }> = [];
  let pos = 0;

  while (pos < input.length) {
    const lt = lower.indexOf('<', pos);
    if (lt === -1) break;
    if (lower[lt + 1] === '/') {
      pos = lt + 2;
      continue;
    }
    let nameEnd = lt + 1;
    while (nameEnd < lower.length && /[a-z0-9]/.test(lower[nameEnd]!)) {
      nameEnd += 1;
    }
    const tag = lower.slice(lt + 1, nameEnd);
    if (!tagNames.has(tag) || !isTagNameBoundary(lower[nameEnd])) {
      pos = Math.max(lt + 1, nameEnd);
      continue;
    }
    const openEnd = lower.indexOf('>', nameEnd);
    if (openEnd === -1) break;
    if (lower[openEnd - 1] === '/') {
      pos = openEnd + 1;
      continue;
    }
    const closeToken = `</${tag}`;
    let closeStart = lower.indexOf(closeToken, openEnd + 1);
    while (closeStart !== -1 && !isTagNameBoundary(lower[closeStart + closeToken.length])) {
      closeStart = lower.indexOf(closeToken, closeStart + closeToken.length);
    }
    if (closeStart === -1) {
      // Unclosed tag: advance past '>' and keep scanning in linear time.
      pos = openEnd + 1;
      continue;
    }
    const closeEnd = lower.indexOf('>', closeStart + closeToken.length);
    if (closeEnd === -1) break;
    results.push({ tag, inner: input.slice(openEnd + 1, closeStart) });
    pos = closeEnd + 1;
  }
  return results;
}

const HTML_BLOCK_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'tr', 'pre', 'blockquote']);
const HTML_CELL_TAGS = new Set(['td', 'th']);

export function htmlToBlocks(html: string): DocxBlock[] {
  if (html.length > MAX_DOC_TEXT_CHARS) {
    throw new Error('Input HTML exceeds maximum supported size (5 MB).');
  }
  // Never execute HTML: strip comments/script/style/noscript in linear time without backtracking regexes.
  const withoutComments = stripDelimited(html, '<!--', '-->');
  const withoutScripts = stripTagBlocks(withoutComments, 'script');
  const withoutStyles = stripTagBlocks(withoutScripts, 'style');
  const cleaned = stripTagBlocks(withoutStyles, 'noscript').replace(/<br\s*\/?>/gi, '\n');

  const blocks: DocxBlock[] = [];
  const stripTags = (raw: string) => decodeBasicEntities(raw.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

  for (const { tag, inner } of extractTagInnerContents(cleaned, HTML_BLOCK_TAGS)) {
    if (tag.startsWith('h')) {
      const text = stripTags(inner);
      if (text) {
        const level = Number(tag[1]) as 1 | 2 | 3 | 4 | 5 | 6;
        blocks.push({ type: 'heading', level, runs: [{ text, bold: true }] });
      }
      continue;
    }

    if (tag === 'li') {
      const text = stripTags(inner);
      if (text) {
        blocks.push({ type: 'list-item', ordered: false, level: 0, runs: [{ text }] });
      }
      continue;
    }

    if (tag === 'tr') {
      const cells = extractTagInnerContents(inner, HTML_CELL_TAGS)
        .map((c) => stripTags(c.inner))
        .filter((v) => v.length > 0);
      if (cells.length > 0) {
        blocks.push({ type: 'paragraph', runs: [{ text: cells.join('  |  ') }] });
      }
      continue;
    }

    if (tag === 'pre') {
      const text = decodeBasicEntities(inner.replace(/<[^>]+>/g, '')).trimEnd();
      if (text) {
        blocks.push({ type: 'paragraph', runs: [{ text, code: true }] });
      }
      continue;
    }

    const text = stripTags(inner);
    if (text) {
      blocks.push({ type: 'paragraph', runs: [{ text }] });
    }
  }

  if (blocks.length === 0) {
    const fallback = stripTags(cleaned);
    if (fallback) {
      blocks.push({ type: 'paragraph', runs: [{ text: fallback }] });
    }
  }

  return blocks;
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const safe = sanitizePdfText(text);
  const rawLines = safe.split('\n');
  const wrapped: string[] = [];

  for (const rawLine of rawLines) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      wrapped.push('');
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i += 1) {
      const next = `${current} ${words[i]!}`;
      if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
        current = next;
      } else {
        wrapped.push(current);
        current = words[i]!;
      }
    }
    wrapped.push(current);
  }
  return wrapped;
}

function runsToPlainText(runs: DocxRun[]): string {
  return runs.map((r) => r.text).join('');
}

export async function blocksToPdf(
  blocks: DocxBlock[],
  options: { pageSize?: PdfPageSizePreset } = {},
): Promise<Blob> {
  const { width, height } = PAGE_DIMS[options.pageSize ?? 'a4'];
  const marginX = 52;
  const marginTop = 56;
  const marginBottom = 56;
  const maxWidth = width - marginX * 2;

  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  let page = doc.addPage([width, height]);
  let cursorY = height - marginTop;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < marginBottom) {
      page = doc.addPage([width, height]);
      cursorY = height - marginTop;
    }
  };

  let orderedCounter = 0;

  for (const block of blocks) {
    if (block.type !== 'list-item' || !block.ordered) {
      orderedCounter = 0;
    }

    if (block.type === 'heading') {
      const fontSize =
        block.level === 1 ? 20 : block.level === 2 ? 16 : block.level === 3 ? 13.5 : 12;
      const lineHeight = fontSize * 1.38;
      cursorY -= block.level === 1 ? 6 : 8;
      const lines = wrapTextLines(runsToPlainText(block.runs), fontBold, fontSize, maxWidth);
      for (const line of lines) {
        ensureSpace(lineHeight);
        page.drawText(line, {
          x: marginX,
          y: cursorY,
          size: fontSize,
          font: fontBold,
          color: rgb(0.09, 0.09, 0.08),
        });
        cursorY -= lineHeight;
      }
      cursorY -= 6;
      continue;
    }

    if (block.type === 'table') {
      const fontSize = 10;
      const lineHeight = 14;
      for (const row of block.rows) {
        const rowText = row.map((cell) => runsToPlainText(cell).trim()).join('  |  ');
        const lines = wrapTextLines(rowText, fontRegular, fontSize, maxWidth);
        for (const line of lines) {
          ensureSpace(lineHeight);
          page.drawText(line, {
            x: marginX,
            y: cursorY,
            size: fontSize,
            font: fontRegular,
            color: rgb(0.15, 0.15, 0.14),
          });
          cursorY -= lineHeight;
        }
      }
      cursorY -= 8;
      continue;
    }

    if (block.type === 'list-item') {
      const fontSize = 11;
      const lineHeight = 16;
      orderedCounter = block.ordered ? orderedCounter + 1 : 0;
      const marker = block.ordered ? `${orderedCounter}. ` : '- ';
      const indent = 16 + Math.min(3, block.level) * 14;
      const lines = wrapTextLines(
        runsToPlainText(block.runs),
        fontRegular,
        fontSize,
        maxWidth - indent,
      );
      lines.forEach((line, idx) => {
        ensureSpace(lineHeight);
        if (idx === 0) {
          page.drawText(marker, {
            x: marginX + indent - 12,
            y: cursorY,
            size: fontSize,
            font: fontBold,
            color: rgb(0.12, 0.12, 0.11),
          });
        }
        page.drawText(line, {
          x: marginX + indent,
          y: cursorY,
          size: fontSize,
          font: fontRegular,
          color: rgb(0.12, 0.12, 0.11),
        });
        cursorY -= lineHeight;
      });
      cursorY -= 3;
      continue;
    }

    const isCode = block.runs.every((r) => r.code);
    const isAllBold = block.runs.length > 0 && block.runs.every((r) => r.bold);
    const isAllItalic = block.runs.length > 0 && block.runs.every((r) => r.italic);
    const activeFont = isCode
      ? fontMono
      : isAllBold
        ? fontBold
        : isAllItalic
          ? fontItalic
          : fontRegular;
    const fontSize = isCode ? 9.5 : 11;
    const lineHeight = isCode ? 13.5 : 16;
    const lines = wrapTextLines(runsToPlainText(block.runs), activeFont, fontSize, maxWidth);

    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line.length > 0) {
        page.drawText(line, {
          x: marginX,
          y: cursorY,
          size: fontSize,
          font: activeFont,
          color: isCode ? rgb(0.2, 0.2, 0.18) : rgb(0.12, 0.12, 0.11),
        });
      }
      cursorY -= lineHeight;
    }
    cursorY -= 6;
  }

  const bytes = await doc.save({ useObjectStreams: true });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export async function markdownOrHtmlToPdf(
  input: string,
  kind: 'markdown' | 'html',
  options?: { pageSize?: PdfPageSizePreset },
): Promise<Blob> {
  const blocks = kind === 'html' ? htmlToBlocks(input) : markdownToBlocks(input);
  if (blocks.length === 0) {
    throw new Error('Add some text content before generating a PDF.');
  }
  return blocksToPdf(blocks, options);
}

export async function docxToPdf(
  file: Blob,
  options?: { pageSize?: PdfPageSizePreset },
): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = readDocx(bytes);
  if (parsed.blocks.length === 0) {
    throw new Error('This DOCX file contains no readable text content.');
  }
  return blocksToPdf(parsed.blocks, options);
}

export interface StructuredPdfLine {
  text: string;
  fontSize: number;
}

export interface StructuredPdfPage {
  pageNumber: number;
  lines: StructuredPdfLine[];
}

export function textPagesToMarkdown(pages: StructuredPdfPage[]): string {
  const allSizes = pages
    .flatMap((p) => p.lines.map((l) => l.fontSize))
    .filter((s) => Number.isFinite(s) && s > 0)
    .sort((a, b) => a - b);
  const medianSize = allSizes.length > 0 ? allSizes[Math.floor(allSizes.length / 2)]! : 11;

  const sections: string[] = [];

  for (const page of pages) {
    const outLines: string[] = [];
    for (const line of page.lines) {
      const text = line.text.trim();
      if (!text) continue;
      if (line.fontSize >= medianSize * 1.45 && text.length <= 140) {
        outLines.push(`# ${text}`);
      } else if (line.fontSize >= medianSize * 1.2 && text.length <= 140) {
        outLines.push(`## ${text}`);
      } else {
        outLines.push(text);
      }
    }
    if (outLines.length > 0) {
      sections.push(outLines.join('\n\n'));
    }
  }

  return sections.join('\n\n---\n\n');
}

function buildWordRunsXml(runs: DocxRun[]): string {
  return runs
    .map((run) => {
      const props: string[] = [];
      if (run.bold) props.push('<w:b/>');
      if (run.italic) props.push('<w:i/>');
      if (run.strike) props.push('<w:strike/>');
      const rPr = props.length > 0 ? `<w:rPr>${props.join('')}</w:rPr>` : '';
      const escaped = escapeXml(run.text);
      return `<w:r>${rPr}<w:t xml:space="preserve">${escaped}</w:t></w:r>`;
    })
    .join('');
}

export function buildDocxFromBlocks(blocks: DocxBlock[]): Blob {
  const bodyParts: string[] = [];

  for (const block of blocks) {
    if (block.type === 'heading') {
      const styleLevel = Math.min(3, Math.max(1, block.level));
      bodyParts.push(
        `<w:p><w:pPr><w:pStyle w:val="Heading${styleLevel}"/></w:pPr>${buildWordRunsXml(
          block.runs,
        )}</w:p>`,
      );
      continue;
    }

    if (block.type === 'list-item') {
      const prefixRun: DocxRun = { text: block.ordered ? '1. ' : '• ' };
      bodyParts.push(`<w:p>${buildWordRunsXml([prefixRun, ...block.runs])}</w:p>`);
      continue;
    }

    if (block.type === 'table') {
      for (const row of block.rows) {
        const text = row.map((cell) => runsToPlainText(cell).trim()).join(' | ');
        bodyParts.push(`<w:p>${buildWordRunsXml([{ text }])}</w:p>`);
      }
      continue;
    }

    bodyParts.push(`<w:p>${buildWordRunsXml(block.runs)}</w:p>`);
  }

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${bodyParts.join('')}<w:sectPr/></w:body></w:document>`;

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

  const docRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>' +
    '</w:styles>';

  const archive = zipSync({
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'word/_rels/document.xml.rels': strToU8(docRelsXml),
    'word/styles.xml': strToU8(stylesXml),
    'word/document.xml': strToU8(documentXml),
  });

  const copy = new Uint8Array(archive.byteLength);
  copy.set(archive);
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
