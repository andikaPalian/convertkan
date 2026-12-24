// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { XMLParser } from 'fast-xml-parser';
import { strFromU8, unzipSync } from 'fflate';

export type DocxOutputFormat = 'md' | 'html' | 'txt';

export interface DocxRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  href?: string;
}

export type DocxBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; runs: DocxRun[] }
  | { type: 'paragraph'; runs: DocxRun[] }
  | { type: 'list-item'; ordered: boolean; level: number; runs: DocxRun[] }
  | { type: 'table'; rows: DocxRun[][][] };

export interface DocxDocument {
  blocks: DocxBlock[];
  paragraphCount: number;
  tableCount: number;
  wordCount: number;
}

export interface DocxConvertResult {
  blob: Blob;
  text: string;
  outputFormat: DocxOutputFormat;
  paragraphCount: number;
  tableCount: number;
  wordCount: number;
}

const MIME_BY_FORMAT: Record<DocxOutputFormat, string> = {
  md: 'text/markdown;charset=utf-8',
  html: 'text/html;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
};

const MAX_ARCHIVE_BYTES = 150 * 1024 * 1024;
const MAX_ARCHIVE_FILES = 1000;
const MAX_ARCHIVE_RATIO = 120;

const ORDERED_NUM_FMTS = new Set([
  'decimal',
  'decimalzero',
  'lowerletter',
  'upperletter',
  'lowerroman',
  'upperroman',
  'ordinal',
]);

const MONO_FONT_RE = /(consolas|courier|menlo|monaco|mono|fira\s*code|source\s*code)/i;

export function docxMimeForFormat(format: DocxOutputFormat): string {
  return MIME_BY_FORMAT[format];
}

function sanitizeArchivePath(raw: string): string {
  const normalized = raw.replaceAll('\\', '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter((part) => part && part !== '.' && part !== '..');
  return parts.join('/');
}

function safeUnzip(bytes: Uint8Array): Record<string, Uint8Array> {
  let totalUncompressed = 0;
  let fileCount = 0;
  const compressedSize = Math.max(1, bytes.byteLength);

  const rawEntries = unzipSync(bytes, {
    filter(info) {
      if (info.name.endsWith('/')) return false;
      fileCount += 1;
      if (fileCount > MAX_ARCHIVE_FILES) {
        throw new Error(`DOCX archive exceeds maximum file count (${MAX_ARCHIVE_FILES}).`);
      }
      totalUncompressed += info.originalSize;
      if (totalUncompressed > MAX_ARCHIVE_BYTES) {
        throw new Error('DOCX archive exceeds safe uncompressed size limit (150 MB).');
      }
      if (totalUncompressed > 1024 * 1024 && totalUncompressed / compressedSize > MAX_ARCHIVE_RATIO) {
        throw new Error(
          `DOCX archive rejected for safety: compression ratio exceeds ${MAX_ARCHIVE_RATIO}x.`,
        );
      }
      return true;
    },
  });

  const normalized: Record<string, Uint8Array> = {};
  for (const [key, val] of Object.entries(rawEntries)) {
    const safeKey = sanitizeArchivePath(key);
    if (safeKey) normalized[safeKey] = val;
  }
  return normalized;
}

function decodeXmlEntitiesBasic(text: string): string {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&#10;', '\n')
    .replaceAll('&#13;', '\r')
    .replaceAll('&#9;', '\t')
    .replaceAll('&amp;', '&');
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeHref(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = decodeXmlEntitiesBasic(raw).trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function parseRelationships(xml: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!xml) return map;
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
    parseTagValue: false,
    parseAttributeValue: false,
  });
  const doc = parser.parse(xml) as {
    Relationships?: {
      Relationship?: Array<{ '@_Id'?: string; '@_Target'?: string; '@_Type'?: string }>;
    };
  };
  for (const rel of asArray(doc.Relationships?.Relationship)) {
    const id = rel['@_Id'];
    const target = rel['@_Target'];
    const type = rel['@_Type'] ?? '';
    if (!id || !target) continue;
    if (type.includes('hyperlink')) {
      const safe = sanitizeHref(target);
      if (safe) map.set(id, safe);
    }
  }
  return map;
}

function parseNumbering(xml: string | null): Map<string, Map<number, boolean>> {
  // Map numId -> (ilvl -> isOrdered)
  const numMap = new Map<string, Map<number, boolean>>();
  if (!xml) return numMap;

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
    parseTagValue: false,
    parseAttributeValue: false,
    isArray: (name) => ['w:abstractNum', 'w:lvl', 'w:num'].includes(name),
  });

  const doc = parser.parse(xml) as {
    'w:numbering'?: {
      'w:abstractNum'?: Array<{
        '@_w:abstractNumId'?: string;
        'w:lvl'?: Array<{
          '@_w:ilvl'?: string;
          'w:numFmt'?: { '@_w:val'?: string };
        }>;
      }>;
      'w:num'?: Array<{
        '@_w:numId'?: string;
        'w:abstractNumId'?: { '@_w:val'?: string };
      }>;
    };
  };

  const abstractFormats = new Map<string, Map<number, boolean>>();
  for (const abs of asArray(doc['w:numbering']?.['w:abstractNum'])) {
    const absId = abs['@_w:abstractNumId'];
    if (!absId) continue;
    const levels = new Map<number, boolean>();
    for (const lvl of asArray(abs['w:lvl'])) {
      const ilvl = Number(lvl['@_w:ilvl'] ?? 0);
      const fmt = String(lvl['w:numFmt']?.['@_w:val'] ?? 'bullet').toLowerCase();
      levels.set(Number.isFinite(ilvl) ? ilvl : 0, ORDERED_NUM_FMTS.has(fmt));
    }
    abstractFormats.set(absId, levels);
  }

  for (const num of asArray(doc['w:numbering']?.['w:num'])) {
    const numId = num['@_w:numId'];
    const absId = num['w:abstractNumId']?.['@_w:val'];
    if (!numId || !absId) continue;
    const levels = abstractFormats.get(absId);
    if (levels) numMap.set(numId, levels);
  }
  return numMap;
}

type OrderedNode = Record<string, unknown> & { ':@'?: Record<string, string> };

function getTagName(node: OrderedNode): string | null {
  for (const key of Object.keys(node)) {
    if (key !== ':@') return key;
  }
  return null;
}

function getChildren(node: OrderedNode, tag: string): OrderedNode[] {
  const val = node[tag];
  return Array.isArray(val) ? (val as OrderedNode[]) : [];
}

function getAttr(node: OrderedNode, name: string): string | undefined {
  return node[':@']?.[`@_${name}`];
}

function isToggleEnabled(node: OrderedNode): boolean {
  const val = getAttr(node, 'w:val');
  if (val === undefined) return true;
  const lower = String(val).toLowerCase();
  return lower !== '0' && lower !== 'false' && lower !== 'off' && lower !== 'none';
}

function parseRunFormatting(rPrChildren: OrderedNode[]): Omit<DocxRun, 'text'> {
  const fmt: Omit<DocxRun, 'text'> = {};
  for (const child of rPrChildren) {
    const tag = getTagName(child);
    if (!tag) continue;
    if (tag === 'w:b' && isToggleEnabled(child)) fmt.bold = true;
    if (tag === 'w:i' && isToggleEnabled(child)) fmt.italic = true;
    if ((tag === 'w:strike' || tag === 'w:dstrike') && isToggleEnabled(child)) fmt.strike = true;
    if (tag === 'w:rFonts') {
      const font =
        getAttr(child, 'w:ascii') ??
        getAttr(child, 'w:hAnsi') ??
        getAttr(child, 'w:cs') ??
        '';
      if (MONO_FONT_RE.test(font)) fmt.code = true;
    }
  }
  return fmt;
}

function collectOrderedText(nodes: OrderedNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (typeof node['#text'] === 'string' || typeof node['#text'] === 'number') {
      out += decodeXmlEntitiesBasic(String(node['#text']));
      continue;
    }
    const tag = getTagName(node);
    if (!tag) continue;
    if (tag === 'w:br') out += '\n';
    else if (tag === 'w:tab') out += '\t';
    else out += collectOrderedText(getChildren(node, tag));
  }
  return out;
}

function parseRunNode(runChildren: OrderedNode[], href?: string): DocxRun[] {
  let fmt: Omit<DocxRun, 'text'> = href ? { href } : {};
  let text = '';

  for (const child of runChildren) {
    const tag = getTagName(child);
    if (!tag) continue;
    if (tag === 'w:rPr') {
      fmt = { ...parseRunFormatting(getChildren(child, 'w:rPr')), ...(href ? { href } : {}) };
    } else if (tag === 'w:t') {
      text += collectOrderedText(getChildren(child, 'w:t'));
    } else if (tag === 'w:br' || tag === 'w:cr') {
      text += '\n';
    } else if (tag === 'w:tab') {
      text += '\t';
    }
  }

  if (!text) return [];
  return [{ text, ...fmt }];
}

function mergeAdjacentRuns(runs: DocxRun[]): DocxRun[] {
  const merged: DocxRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(run.bold) &&
      Boolean(prev.italic) === Boolean(run.italic) &&
      Boolean(prev.strike) === Boolean(run.strike) &&
      Boolean(prev.code) === Boolean(run.code) &&
      prev.href === run.href
    ) {
      prev.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }
  return merged;
}

function parseHeadingLevel(styleVal: string | undefined): 1 | 2 | 3 | 4 | 5 | 6 | null {
  if (!styleVal) return null;
  const lower = styleVal.toLowerCase().replace(/\s+/g, '');
  if (lower === 'title') return 1;
  if (lower === 'subtitle') return 2;
  const match = lower.match(/^heading([1-6])$/);
  if (match) return Number(match[1]) as 1 | 2 | 3 | 4 | 5 | 6;
  return null;
}

function parseParagraphNode(
  pChildren: OrderedNode[],
  rels: Map<string, string>,
  numbering: Map<string, Map<number, boolean>>,
): DocxBlock | null {
  let headingLevel: 1 | 2 | 3 | 4 | 5 | 6 | null = null;
  let numId: string | undefined;
  let ilvl = 0;
  const runs: DocxRun[] = [];

  for (const child of pChildren) {
    const tag = getTagName(child);
    if (!tag) continue;

    if (tag === 'w:pPr') {
      for (const prop of getChildren(child, 'w:pPr')) {
        const pTag = getTagName(prop);
        if (pTag === 'w:pStyle') {
          headingLevel = parseHeadingLevel(getAttr(prop, 'w:val'));
        } else if (pTag === 'w:numPr') {
          for (const nProp of getChildren(prop, 'w:numPr')) {
            const nTag = getTagName(nProp);
            if (nTag === 'w:numId') numId = getAttr(nProp, 'w:val');
            if (nTag === 'w:ilvl') {
              const parsed = Number(getAttr(nProp, 'w:val') ?? 0);
              ilvl = Number.isFinite(parsed) && parsed >= 0 ? Math.min(6, Math.floor(parsed)) : 0;
            }
          }
        }
      }
    } else if (tag === 'w:r') {
      runs.push(...parseRunNode(getChildren(child, 'w:r')));
    } else if (tag === 'w:hyperlink') {
      const rId = getAttr(child, 'r:id');
      const href = rId ? rels.get(rId) : undefined;
      for (const hChild of getChildren(child, 'w:hyperlink')) {
        if (getTagName(hChild) === 'w:r') {
          runs.push(...parseRunNode(getChildren(hChild, 'w:r'), href));
        }
      }
    }
  }

  const mergedRuns = mergeAdjacentRuns(runs);
  const plainText = mergedRuns.map((r) => r.text).join('');
  if (!plainText.trim()) return null;

  if (headingLevel) {
    return { type: 'heading', level: headingLevel, runs: mergedRuns };
  }
  if (numId !== undefined) {
    const ordered = numbering.get(numId)?.get(ilvl) ?? false;
    return { type: 'list-item', ordered, level: ilvl, runs: mergedRuns };
  }
  return { type: 'paragraph', runs: mergedRuns };
}

function parseTableNode(
  tblChildren: OrderedNode[],
  rels: Map<string, string>,
  numbering: Map<string, Map<number, boolean>>,
): DocxBlock | null {
  const rows: DocxRun[][][] = [];
  for (const child of tblChildren) {
    if (getTagName(child) !== 'w:tr') continue;
    const rowCells: DocxRun[][] = [];
    for (const trChild of getChildren(child, 'w:tr')) {
      if (getTagName(trChild) !== 'w:tc') continue;
      const cellRuns: DocxRun[] = [];
      let paraIndex = 0;
      for (const tcChild of getChildren(trChild, 'w:tc')) {
        if (getTagName(tcChild) !== 'w:p') continue;
        const block = parseParagraphNode(getChildren(tcChild, 'w:p'), rels, numbering);
        if (block && block.type !== 'table') {
          if (paraIndex > 0 && cellRuns.length > 0) {
            cellRuns.push({ text: '\n' });
          }
          cellRuns.push(...block.runs);
          paraIndex += 1;
        }
      }
      rowCells.push(mergeAdjacentRuns(cellRuns));
    }
    if (rowCells.length > 0) rows.push(rowCells);
  }
  return rows.length > 0 ? { type: 'table', rows } : null;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function readDocx(bytes: Uint8Array): DocxDocument {
  const entries = safeUnzip(bytes);
  const docBytes = entries['word/document.xml'];
  if (!docBytes) {
    throw new Error('Invalid DOCX file: missing word/document.xml.');
  }

  const rels = parseRelationships(
    entries['word/_rels/document.xml.rels']
      ? strFromU8(entries['word/_rels/document.xml.rels'])
      : null,
  );
  const numbering = parseNumbering(
    entries['word/numbering.xml'] ? strFromU8(entries['word/numbering.xml']) : null,
  );

  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
    trimValues: false,
    parseTagValue: false,
    parseAttributeValue: false,
  });

  const ordered = parser.parse(strFromU8(docBytes)) as OrderedNode[];
  const docRoot = ordered.find((n) => getTagName(n) === 'w:document');
  const bodyNode = docRoot
    ? getChildren(docRoot, 'w:document').find((n) => getTagName(n) === 'w:body')
    : undefined;
  const bodyChildren = bodyNode ? getChildren(bodyNode, 'w:body') : [];

  const blocks: DocxBlock[] = [];
  let paragraphCount = 0;
  let tableCount = 0;

  for (const child of bodyChildren) {
    const tag = getTagName(child);
    if (tag === 'w:p') {
      const block = parseParagraphNode(getChildren(child, 'w:p'), rels, numbering);
      if (block) {
        blocks.push(block);
        paragraphCount += 1;
      }
    } else if (tag === 'w:tbl') {
      const block = parseTableNode(getChildren(child, 'w:tbl'), rels, numbering);
      if (block) {
        blocks.push(block);
        tableCount += 1;
      }
    }
  }

  const doc: DocxDocument = { blocks, paragraphCount, tableCount, wordCount: 0 };
  doc.wordCount = countWords(docxToText(doc));
  return doc;
}

function runsToPlainText(runs: DocxRun[]): string {
  return runs.map((r) => r.text).join('');
}

export function docxToText(doc: DocxDocument): string {
  const parts: string[] = [];
  let orderedCounter = 0;

  for (const block of doc.blocks) {
    if (block.type === 'list-item') {
      const indent = '  '.repeat(block.level);
      if (block.ordered) {
        orderedCounter += 1;
        parts.push(`${indent}${orderedCounter}. ${runsToPlainText(block.runs).trim()}`);
      } else {
        orderedCounter = 0;
        parts.push(`${indent}- ${runsToPlainText(block.runs).trim()}`);
      }
      continue;
    }

    orderedCounter = 0;
    if (block.type === 'heading' || block.type === 'paragraph') {
      parts.push(runsToPlainText(block.runs).trim());
    } else if (block.type === 'table') {
      const lines = block.rows.map((row) =>
        row.map((cell) => runsToPlainText(cell).replace(/\s+/g, ' ').trim()).join('\t'),
      );
      parts.push(lines.join('\n'));
    }
  }

  return parts.filter(Boolean).join('\n\n');
}

function renderMarkdownRun(run: DocxRun): string {
  const raw = run.text;
  if (!raw.trim()) return raw;
  const leading = raw.match(/^\s*/)?.[0] ?? '';
  const trailing = raw.match(/\s*$/)?.[0] ?? '';
  let body = raw.trim();

  if (run.code) body = `\`${body.replaceAll('`', '\\`')}\``;
  if (run.strike) body = `~~${body}~~`;
  if (run.bold && run.italic) body = `***${body}***`;
  else if (run.bold) body = `**${body}**`;
  else if (run.italic) body = `*${body}*`;
  if (run.href) body = `[${body}](${run.href})`;

  return `${leading}${body}${trailing}`;
}

function runsToMarkdown(runs: DocxRun[]): string {
  return runs.map(renderMarkdownRun).join('').trim();
}

export function docxToMarkdown(doc: DocxDocument): string {
  const lines: string[] = [];
  let orderedCounter = 0;

  for (let i = 0; i < doc.blocks.length; i += 1) {
    const block = doc.blocks[i]!;
    const prev = doc.blocks[i - 1];

    if (block.type === 'list-item') {
      const indent = '  '.repeat(block.level);
      const marker = block.ordered ? `${(orderedCounter += 1)}. ` : ((orderedCounter = 0), '- ');
      if (prev && prev.type !== 'list-item') lines.push('');
      lines.push(`${indent}${marker}${runsToMarkdown(block.runs)}`);
      continue;
    }

    orderedCounter = 0;
    if (lines.length > 0) lines.push('');

    if (block.type === 'heading') {
      lines.push(`${'#'.repeat(block.level)} ${runsToPlainText(block.runs).trim()}`);
    } else if (block.type === 'paragraph') {
      lines.push(runsToMarkdown(block.runs));
    } else if (block.type === 'table') {
      const colCount = block.rows.reduce((max, row) => Math.max(max, row.length), 0);
      const escapeCell = (runs: DocxRun[] | undefined) =>
        runsToMarkdown(runs ?? []).replaceAll('\n', '<br>').replaceAll('|', '\\|');

      const header = block.rows[0] ?? [];
      const headerCols = Array.from({ length: colCount }, (_, c) => escapeCell(header[c]));
      lines.push(`| ${headerCols.join(' | ')} |`);
      lines.push(`| ${headerCols.map(() => '---').join(' | ')} |`);
      for (let r = 1; r < block.rows.length; r += 1) {
        const row = block.rows[r]!;
        const cols = Array.from({ length: colCount }, (_, c) => escapeCell(row[c]));
        lines.push(`| ${cols.join(' | ')} |`);
      }
    }
  }

  return lines.join('\n').trim() + '\n';
}

function renderHtmlRun(run: DocxRun): string {
  let html = escapeHtml(run.text).replaceAll('\n', '<br>');
  if (run.code) html = `<code>${html}</code>`;
  if (run.strike) html = `<s>${html}</s>`;
  if (run.italic) html = `<em>${html}</em>`;
  if (run.bold) html = `<strong>${html}</strong>`;
  if (run.href) {
    html = `<a href="${escapeHtml(run.href)}" rel="noopener noreferrer">${html}</a>`;
  }
  return html;
}

function runsToHtml(runs: DocxRun[]): string {
  return runs.map(renderHtmlRun).join('');
}

export function docxToHtml(doc: DocxDocument): string {
  const out: string[] = [];
  let activeList: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (activeList) {
      out.push(`</${activeList}>`);
      activeList = null;
    }
  };

  for (const block of doc.blocks) {
    if (block.type === 'list-item') {
      const targetList: 'ul' | 'ol' = block.ordered ? 'ol' : 'ul';
      if (activeList !== targetList) {
        closeList();
        out.push(`<${targetList}>`);
        activeList = targetList;
      }
      out.push(`  <li>${runsToHtml(block.runs)}</li>`);
      continue;
    }

    closeList();
    if (block.type === 'heading') {
      out.push(`<h${block.level}>${runsToHtml(block.runs)}</h${block.level}>`);
    } else if (block.type === 'paragraph') {
      out.push(`<p>${runsToHtml(block.runs)}</p>`);
    } else if (block.type === 'table') {
      out.push('<table>');
      block.rows.forEach((row, rIdx) => {
        const tag = rIdx === 0 ? 'th' : 'td';
        out.push('  <tr>');
        for (const cell of row) {
          out.push(`    <${tag}>${runsToHtml(cell)}</${tag}>`);
        }
        out.push('  </tr>');
      });
      out.push('</table>');
    }
  }
  closeList();

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '<title>Converted Document</title>',
    '<style>',
    'body{font-family:system-ui,-apple-system,sans-serif;line-height:1.6;max-width:760px;margin:24px auto;padding:0 16px;color:#111;background:#fff}',
    'table{border-collapse:collapse;width:100%;margin:16px 0}',
    'th,td{border:1px solid #d4d4d0;padding:8px 10px;text-align:left}',
    'th{background:#f3efe6;font-weight:700}',
    'code{background:#f3efe6;padding:1px 4px;border-radius:4px;font-family:monospace}',
    '</style>',
    '</head>',
    '<body>',
    ...out,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

export async function convertDocx(
  file: Blob,
  options: { outputFormat: DocxOutputFormat },
): Promise<DocxConvertResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = readDocx(bytes);
  const text =
    options.outputFormat === 'html'
      ? docxToHtml(doc)
      : options.outputFormat === 'txt'
        ? docxToText(doc)
        : docxToMarkdown(doc);

  return {
    blob: new Blob([text], { type: MIME_BY_FORMAT[options.outputFormat] }),
    text,
    outputFormat: options.outputFormat,
    paragraphCount: doc.paragraphCount,
    tableCount: doc.tableCount,
    wordCount: doc.wordCount,
  };
}
