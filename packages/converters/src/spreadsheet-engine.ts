// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { XMLParser } from 'fast-xml-parser';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export type SpreadsheetFormat = 'xlsx' | 'ods' | 'csv' | 'json';
export type CellValue = string | number | boolean | null;

export interface SpreadsheetSheet {
  name: string;
  rows: CellValue[][];
}

export interface SpreadsheetWorkbook {
  sheets: SpreadsheetSheet[];
}

export interface SpreadsheetInspectResult {
  format: SpreadsheetFormat;
  sheetNames: string[];
  rowCount: number;
  columnCount: number;
  previewRows: CellValue[][];
}

export interface SpreadsheetConvertOptions {
  inputFormat?: SpreadsheetFormat;
  outputFormat: SpreadsheetFormat;
  sheetIndex?: number;
}

export interface SpreadsheetConvertResult {
  blob: Blob;
  sheetNames: string[];
  selectedSheetIndex: number;
  rowCount: number;
  columnCount: number;
  previewRows: CellValue[][];
}

const MIME_BY_FORMAT: Record<SpreadsheetFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv;charset=utf-8',
  json: 'application/json;charset=utf-8',
};

const MAX_ARCHIVE_BYTES = 150 * 1024 * 1024;
const MAX_ARCHIVE_FILES = 1000;
const MAX_ARCHIVE_RATIO = 120;
const MAX_REPEAT_EXPAND = 10_000;
const MAX_GRID_CELLS = 500_000;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const EXCEL_BUILTIN_DATE_IDS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47,
]);

export function spreadsheetMimeForFormat(format: SpreadsheetFormat): string {
  return MIME_BY_FORMAT[format];
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function escapeXml(value: string): string {
  // Strip illegal XML 1.0 control characters before escaping.
  let cleaned = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const valid =
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd);
    if (valid) cleaned += value[i]!;
  }
  return cleaned
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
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
        throw new Error(`Spreadsheet archive exceeds maximum file count (${MAX_ARCHIVE_FILES}).`);
      }
      totalUncompressed += info.originalSize;
      if (totalUncompressed > MAX_ARCHIVE_BYTES) {
        throw new Error('Spreadsheet archive exceeds safe uncompressed size limit (150 MB).');
      }
      if (totalUncompressed > 1024 * 1024 && totalUncompressed / compressedSize > MAX_ARCHIVE_RATIO) {
        throw new Error(
          `Spreadsheet archive rejected for safety: compression ratio exceeds ${MAX_ARCHIVE_RATIO}x.`,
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

function createSpreadsheetXmlParser(): XMLParser {
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
    trimValues: false,
    parseTagValue: false,
    parseAttributeValue: false,
    allowBooleanAttributes: true,
    isArray: (name) =>
      [
        'sheet',
        'Relationship',
        'si',
        'r',
        'row',
        'c',
        'xf',
        'numFmt',
        'table:table',
        'table:table-row',
        'table:table-cell',
        'table:covered-table-cell',
        'text:p',
      ].includes(name),
  });
}

function readXmlText(entries: Record<string, Uint8Array>, path: string): string | null {
  const bytes = entries[path];
  if (!bytes) return null;
  return strFromU8(bytes);
}

function extractXmlNodeText(node: unknown): string {
  if (node === undefined || node === null) return '';
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractXmlNodeText).join('');
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    if ('#text' in obj) return String(obj['#text'] ?? '');
  }
  return '';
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

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    const code = letters.charCodeAt(i);
    if (code < 65 || code > 90) break;
    index = index * 26 + (code - 64);
  }
  return Math.max(0, index - 1);
}

function indexToColumnLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

function parseCellRef(ref?: string): { row?: number; col?: number } {
  if (!ref) return {};
  const match = ref.toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!match) return {};
  return {
    col: columnLettersToIndex(match[1]!),
    row: Number(match[2]) - 1,
  };
}

function excelSerialToIsoDate(serial: number): string {
  // Excel epoch is 1899-12-30 (accounting for the 1900 leap year bug).
  const utcMs = Math.round((serial - 25569) * 86_400_000);
  if (!Number.isFinite(utcMs)) return String(serial);
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime())) return String(serial);
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hasTime = Math.abs(serial - Math.floor(serial)) > 1e-6;
  if (!hasTime) return `${y}-${m}-${d}`;
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function isDateFormatCode(formatCode: string): boolean {
  const stripped = formatCode
    .replace(/"[^"]*"/g, '')
    .replace(/\\./g, '')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase();
  return /[ymdhis]/.test(stripped) && !/^[@0#.,%e+;\s-]+$/.test(stripped);
}

function parseXlsxDateStyleIndices(xml: string | null): Set<number> {
  const dateStyles = new Set<number>();
  if (!xml) return dateStyles;
  const parser = createSpreadsheetXmlParser();
  const doc = parser.parse(xml) as {
    styleSheet?: {
      numFmts?: { numFmt?: Array<{ '@_numFmtId'?: string; '@_formatCode'?: string }> };
      cellXfs?: { xf?: Array<{ '@_numFmtId'?: string }> };
    };
  };

  const customDateIds = new Set<number>();
  for (const nf of asArray(doc.styleSheet?.numFmts?.numFmt)) {
    const id = Number(nf['@_numFmtId']);
    const code = String(nf['@_formatCode'] ?? '');
    if (Number.isFinite(id) && isDateFormatCode(code)) {
      customDateIds.add(id);
    }
  }

  const xfs = asArray(doc.styleSheet?.cellXfs?.xf);
  for (let i = 0; i < xfs.length; i += 1) {
    const fmtId = Number(xfs[i]?.['@_numFmtId']);
    if (EXCEL_BUILTIN_DATE_IDS.has(fmtId) || customDateIds.has(fmtId)) {
      dateStyles.add(i);
    }
  }
  return dateStyles;
}

function parseXlsxSharedStrings(xml: string | null): string[] {
  if (!xml) return [];
  const parser = createSpreadsheetXmlParser();
  const doc = parser.parse(xml) as {
    sst?: {
      si?: Array<{
        t?: unknown;
        r?: Array<{ t?: unknown }>;
      }>;
    };
  };
  const items = asArray(doc.sst?.si);
  return items.map((si) => {
    if (si.r && si.r.length > 0) {
      return si.r.map((run) => decodeXmlEntitiesBasic(extractXmlNodeText(run.t))).join('');
    }
    return decodeXmlEntitiesBasic(extractXmlNodeText(si.t));
  });
}

function trimTrailingEmptyCells(row: CellValue[]): CellValue[] {
  let end = row.length;
  while (end > 0 && (row[end - 1] === null || row[end - 1] === '')) {
    end -= 1;
  }
  return row.slice(0, end);
}

function trimTrailingEmptyRows(rows: CellValue[][]): CellValue[][] {
  let end = rows.length;
  while (end > 0 && rows[end - 1]!.every((c) => c === null || c === '')) {
    end -= 1;
  }
  return rows.slice(0, end);
}

function sanitizeSheetName(raw: string, fallbackIndex: number, used: Set<string>): string {
  const cleaned = raw
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || `Sheet${fallbackIndex + 1}`;
  let candidate = cleaned;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const tail = `_${suffix}`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tail.length))}${tail}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function readXlsx(bytes: Uint8Array): SpreadsheetWorkbook {
  const entries = safeUnzip(bytes);
  const parser = createSpreadsheetXmlParser();

  const workbookXml = readXmlText(entries, 'xl/workbook.xml');
  if (!workbookXml) {
    throw new Error('Invalid XLSX file: missing xl/workbook.xml.');
  }

  const relsXml = readXmlText(entries, 'xl/_rels/workbook.xml.rels');
  const relTargets = new Map<string, string>();
  if (relsXml) {
    const relsDoc = parser.parse(relsXml) as {
      Relationships?: {
        Relationship?: Array<{ '@_Id'?: string; '@_Target'?: string }>;
      };
    };
    for (const rel of asArray(relsDoc.Relationships?.Relationship)) {
      const id = rel['@_Id'];
      const target = rel['@_Target'];
      if (!id || !target) continue;
      const cleaned = target.replace(/^\/+/, '');
      const fullPath = cleaned.startsWith('xl/') ? cleaned : sanitizeArchivePath(`xl/${cleaned}`);
      relTargets.set(id, fullPath);
    }
  }

  const sharedStrings = parseXlsxSharedStrings(readXmlText(entries, 'xl/sharedStrings.xml'));
  const dateStyles = parseXlsxDateStyleIndices(readXmlText(entries, 'xl/styles.xml'));

  const wbDoc = parser.parse(workbookXml) as {
    workbook?: {
      sheets?: {
        sheet?: Array<{ '@_name'?: string; '@_r:id'?: string; '@_sheetId'?: string }>;
      };
    };
  };

  const sheetNodes = asArray(wbDoc.workbook?.sheets?.sheet);
  const sheets: SpreadsheetSheet[] = [];
  let totalCells = 0;

  for (let s = 0; s < sheetNodes.length; s += 1) {
    const node = sheetNodes[s]!;
    const name = decodeXmlEntitiesBasic(String(node['@_name'] ?? `Sheet${s + 1}`));
    const relId = node['@_r:id'];
    const fallbackPath = `xl/worksheets/sheet${s + 1}.xml`;
    const sheetPath = (relId ? relTargets.get(relId) : undefined) ?? fallbackPath;
    const sheetXml = readXmlText(entries, sheetPath);
    if (!sheetXml) continue;

    const sheetDoc = parser.parse(sheetXml) as {
      worksheet?: {
        sheetData?: {
          row?: Array<{
            '@_r'?: string;
            c?: Array<{
              '@_r'?: string;
              '@_t'?: string;
              '@_s'?: string;
              v?: unknown;
              is?: { t?: unknown; r?: Array<{ t?: unknown }> };
            }>;
          }>;
        };
      };
    };

    const rowNodes = asArray(sheetDoc.worksheet?.sheetData?.row);
    const rows: CellValue[][] = [];

    for (const rowNode of rowNodes) {
      const explicitRow = rowNode['@_r'] ? Number(rowNode['@_r']) - 1 : rows.length;
      while (rows.length < explicitRow && rows.length < MAX_REPEAT_EXPAND) {
        rows.push([]);
      }
      const rowCells: CellValue[] = [];
      let nextCol = 0;
      for (const cell of asArray(rowNode.c)) {
        const parsedRef = parseCellRef(cell['@_r']);
        const colIdx = parsedRef.col ?? nextCol;
        nextCol = colIdx + 1;
        while (rowCells.length < colIdx) rowCells.push(null);

        const cellType = cell['@_t'] ?? '';
        const styleIdx = cell['@_s'] !== undefined ? Number(cell['@_s']) : -1;
        const rawVal = extractXmlNodeText(cell.v);

        let value: CellValue = null;
        if (cellType === 's') {
          const idx = Number(rawVal);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length
            ? sharedStrings[idx]!
            : '';
        } else if (cellType === 'inlineStr') {
          if (cell.is?.r && cell.is.r.length > 0) {
            value = cell.is.r
              .map((run) => decodeXmlEntitiesBasic(extractXmlNodeText(run.t)))
              .join('');
          } else {
            value = decodeXmlEntitiesBasic(extractXmlNodeText(cell.is?.t));
          }
        } else if (cellType === 'b') {
          value = rawVal === '1' || rawVal.toLowerCase() === 'true';
        } else if (cellType === 'str' || cellType === 'e') {
          value = decodeXmlEntitiesBasic(rawVal);
        } else if (rawVal !== '') {
          const num = Number(rawVal);
          if (Number.isFinite(num)) {
            value = dateStyles.has(styleIdx) ? excelSerialToIsoDate(num) : num;
          } else {
            value = decodeXmlEntitiesBasic(rawVal);
          }
        }

        rowCells[colIdx] = value;
        totalCells += 1;
        if (totalCells > MAX_GRID_CELLS) {
          throw new Error('Spreadsheet exceeds maximum supported cell count (500,000 cells).');
        }
      }
      rows.push(trimTrailingEmptyCells(rowCells));
    }

    sheets.push({ name, rows: trimTrailingEmptyRows(rows) });
  }

  return { sheets: sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: [] }] };
}

export function writeXlsx(workbook: SpreadsheetWorkbook): Uint8Array {
  const usedNames = new Set<string>();
  const rawSheets = workbook.sheets.length > 0 ? workbook.sheets : [{ name: 'Sheet1', rows: [] }];
  const sheets = rawSheets.map((s, idx) => ({
    name: sanitizeSheetName(s.name, idx, usedNames),
    rows: s.rows,
  }));

  const archive: Zippable = {};

  const contentTypeOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');

  archive['[Content_Types].xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      contentTypeOverrides +
      `</Types>`,
  );

  archive['_rels/.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );

  const wbSheetsXml = sheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('');

  archive['xl/workbook.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${wbSheetsXml}</sheets></workbook>`,
  );

  const wbRelsXml = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('');

  archive['xl/_rels/workbook.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      wbRelsXml +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`,
  );

  archive['xl/styles.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
      `</styleSheet>`,
  );

  for (let i = 0; i < sheets.length; i += 1) {
    const sheet = sheets[i]!;
    const rowsXml: string[] = [];
    for (let r = 0; r < sheet.rows.length; r += 1) {
      const row = sheet.rows[r]!;
      const cellsXml: string[] = [];
      for (let c = 0; c < row.length; c += 1) {
        const val = row[c];
        if (val === null || val === undefined || val === '') continue;
        const ref = `${indexToColumnLetters(c)}${r + 1}`;
        if (typeof val === 'number' && Number.isFinite(val)) {
          cellsXml.push(`<c r="${ref}"><v>${val}</v></c>`);
        } else if (typeof val === 'boolean') {
          cellsXml.push(`<c r="${ref}" t="b"><v>${val ? 1 : 0}</v></c>`);
        } else {
          const text = String(val);
          const preserve = /^\s|\s$|\n|\r/.test(text) ? ' xml:space="preserve"' : '';
          cellsXml.push(`<c r="${ref}" t="inlineStr"><is><t${preserve}>${escapeXml(text)}</t></is></c>`);
        }
      }
      if (cellsXml.length > 0) {
        rowsXml.push(`<row r="${r + 1}">${cellsXml.join('')}</row>`);
      }
    }
    archive[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<sheetData>${rowsXml.join('')}</sheetData></worksheet>`,
    );
  }

  return zipSync(archive, { level: 6 });
}

interface OdsCellNode {
  '@_office:value-type'?: string;
  '@_office:value'?: string;
  '@_office:boolean-value'?: string;
  '@_office:date-value'?: string;
  '@_table:number-columns-repeated'?: string;
  'text:p'?: unknown;
}

function parseOdsCellValue(cell: OdsCellNode): CellValue {
  const valueType = cell['@_office:value-type'] ?? '';
  if (valueType === 'float' || valueType === 'currency' || valueType === 'percentage') {
    const num = Number(cell['@_office:value']);
    if (Number.isFinite(num)) return num;
  }
  if (valueType === 'boolean') {
    const boolVal = String(cell['@_office:boolean-value'] ?? '').toLowerCase();
    if (boolVal === 'true' || boolVal === '1') return true;
    if (boolVal === 'false' || boolVal === '0') return false;
  }
  if (valueType === 'date' && cell['@_office:date-value']) {
    return String(cell['@_office:date-value']);
  }
  const paragraphs = asArray(cell['text:p']);
  if (paragraphs.length === 0) return null;
  const text = paragraphs.map((p) => decodeXmlEntitiesBasic(extractXmlNodeText(p))).join('\n');
  return text === '' ? null : text;
}

export function readOds(bytes: Uint8Array): SpreadsheetWorkbook {
  const entries = safeUnzip(bytes);
  const contentXml = readXmlText(entries, 'content.xml');
  if (!contentXml) {
    throw new Error('Invalid ODS file: missing content.xml.');
  }

  const parser = createSpreadsheetXmlParser();
  const doc = parser.parse(contentXml) as {
    'office:document-content'?: {
      'office:body'?: {
        'office:spreadsheet'?: {
          'table:table'?: Array<{
            '@_table:name'?: string;
            'table:table-row'?: Array<{
              '@_table:number-rows-repeated'?: string;
              'table:table-cell'?: OdsCellNode[];
            }>;
          }>;
        };
      };
    };
  };

  const tables = asArray(
    doc['office:document-content']?.['office:body']?.['office:spreadsheet']?.['table:table'],
  );

  const sheets: SpreadsheetSheet[] = [];
  let totalCells = 0;

  for (let t = 0; t < tables.length; t += 1) {
    const table = tables[t]!;
    const name = decodeXmlEntitiesBasic(String(table['@_table:name'] ?? `Sheet${t + 1}`));
    const rawRows = asArray(table['table:table-row']);
    const rows: CellValue[][] = [];

    for (const rowNode of rawRows) {
      const cells: CellValue[] = [];
      for (const cellNode of asArray(rowNode['table:table-cell'])) {
        const value = parseOdsCellValue(cellNode);
        const repeatRaw = Number(cellNode['@_table:number-columns-repeated'] ?? 1);
        const repeat = Number.isFinite(repeatRaw) && repeatRaw > 0 ? Math.floor(repeatRaw) : 1;

        // Skip massive empty column repeats (e.g., LibreOffice padding trailing columns).
        if (value === null && repeat > 256) {
          continue;
        }
        const safeRepeat = Math.min(repeat, MAX_REPEAT_EXPAND);
        for (let r = 0; r < safeRepeat; r += 1) {
          cells.push(value);
          totalCells += 1;
          if (totalCells > MAX_GRID_CELLS) {
            throw new Error('Spreadsheet exceeds maximum supported cell count (500,000 cells).');
          }
        }
      }

      const trimmedRow = trimTrailingEmptyCells(cells);
      const rowRepeatRaw = Number(rowNode['@_table:number-rows-repeated'] ?? 1);
      const rowRepeat =
        Number.isFinite(rowRepeatRaw) && rowRepeatRaw > 0 ? Math.floor(rowRepeatRaw) : 1;

      // Never expand huge empty row repeats (e.g., table:number-rows-repeated="1048576").
      if (trimmedRow.length === 0 && rowRepeat > 256) {
        continue;
      }
      const safeRowRepeat = trimmedRow.length === 0 ? Math.min(rowRepeat, 64) : Math.min(rowRepeat, MAX_REPEAT_EXPAND);
      for (let rr = 0; rr < safeRowRepeat; rr += 1) {
        rows.push(rr === 0 ? trimmedRow : [...trimmedRow]);
      }
    }

    sheets.push({ name, rows: trimTrailingEmptyRows(rows) });
  }

  return { sheets: sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: [] }] };
}

export function writeOds(workbook: SpreadsheetWorkbook): Uint8Array {
  const usedNames = new Set<string>();
  const rawSheets = workbook.sheets.length > 0 ? workbook.sheets : [{ name: 'Sheet1', rows: [] }];
  const sheets = rawSheets.map((s, idx) => ({
    name: sanitizeSheetName(s.name, idx, usedNames),
    rows: s.rows,
  }));

  const tablesXml = sheets
    .map((sheet) => {
      const rowsXml = sheet.rows
        .map((row) => {
          const cellsXml = row
            .map((val) => {
              if (val === null || val === undefined || val === '') {
                return '<table:table-cell/>';
              }
              if (typeof val === 'number' && Number.isFinite(val)) {
                return `<table:table-cell office:value-type="float" office:value="${val}"><text:p>${val}</text:p></table:table-cell>`;
              }
              if (typeof val === 'boolean') {
                return `<table:table-cell office:value-type="boolean" office:boolean-value="${val}"><text:p>${val ? 'TRUE' : 'FALSE'}</text:p></table:table-cell>`;
              }
              return `<table:table-cell office:value-type="string"><text:p>${escapeXml(String(val))}</text:p></table:table-cell>`;
            })
            .join('');
          return `<table:table-row>${cellsXml}</table:table-row>`;
        })
        .join('');
      return `<table:table table:name="${escapeXml(sheet.name)}">${rowsXml}</table:table>`;
    })
    .join('');

  const contentXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<office:document-content ` +
    `xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ` +
    `xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ` +
    `xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ` +
    `office:version="1.2">` +
    `<office:body><office:spreadsheet>${tablesXml}</office:spreadsheet></office:body>` +
    `</office:document-content>`;

  const manifestXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">` +
    `<manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>` +
    `<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>` +
    `<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>` +
    `</manifest:manifest>`;

  const metaXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2">` +
    `<office:meta/></office:document-meta>`;

  const archive: Zippable = {
    // ODF requires mimetype to be stored uncompressed.
    mimetype: [strToU8('application/vnd.oasis.opendocument.spreadsheet'), { level: 0 }],
    'content.xml': strToU8(contentXml),
    'meta.xml': strToU8(metaXml),
    'META-INF/manifest.xml': strToU8(manifestXml),
  };

  return zipSync(archive, { level: 6 });
}

function parseCsvToRows(csvText: string): CellValue[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: CellValue[][] = [];
  let row: CellValue[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]!;
    const next = cleaned[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((c) => c !== null && c !== '')) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c !== null && c !== '')) rows.push(row);
  return rows;
}

function escapeCsvCell(value: CellValue): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function writeCsvFromSheet(sheet: SpreadsheetSheet): string {
  return sheet.rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

function toCellValue(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  return JSON.stringify(value);
}

function rowsFromUnknownArray(items: unknown[]): CellValue[][] {
  if (items.length === 0) return [];
  if (Array.isArray(items[0])) {
    return items.map((row) => (Array.isArray(row) ? row.map(toCellValue) : [toCellValue(row)]));
  }
  const headers: string[] = [];
  const normalizedRows = items.map((item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const obj = item as Record<string, unknown>;
      for (const key of Object.keys(obj)) {
        if (!DANGEROUS_KEYS.has(key) && !headers.includes(key)) {
          headers.push(key);
        }
      }
      return obj;
    }
    if (!headers.includes('value')) headers.push('value');
    return { value: item };
  });
  return [
    headers,
    ...normalizedRows.map((obj) => headers.map((h) => toCellValue(obj[h]))),
  ];
}

function readJsonWorkbook(jsonText: string): SpreadsheetWorkbook {
  const parsed: unknown = JSON.parse(jsonText.replace(/^\uFEFF/, '').trim() || '[]');
  if (Array.isArray(parsed)) {
    return { sheets: [{ name: 'Sheet1', rows: rowsFromUnknownArray(parsed) }] };
  }
  if (parsed && typeof parsed === 'object') {
    const entries = Object.entries(parsed as Record<string, unknown>).filter(
      ([key]) => !DANGEROUS_KEYS.has(key),
    );
    const allArrays = entries.length > 0 && entries.every(([, val]) => Array.isArray(val));
    if (allArrays) {
      return {
        sheets: entries.map(([name, val]) => ({
          name,
          rows: rowsFromUnknownArray(val as unknown[]),
        })),
      };
    }
    return { sheets: [{ name: 'Sheet1', rows: rowsFromUnknownArray([parsed]) }] };
  }
  return { sheets: [{ name: 'Sheet1', rows: [['value'], [toCellValue(parsed)]] }] };
}

function writeJsonFromSheet(sheet: SpreadsheetSheet): string {
  if (sheet.rows.length === 0) return '[]';
  const headerRow = sheet.rows[0]!;
  const headers = headerRow.map((h, i) => {
    const label = h === null || h === undefined || String(h).trim() === ''
      ? `column_${i + 1}`
      : String(h);
    return DANGEROUS_KEYS.has(label) ? `column_${i + 1}` : label;
  });

  const objects = sheet.rows.slice(1).map((row) => {
    const obj: Record<string, CellValue> = {};
    for (let i = 0; i < headers.length; i += 1) {
      obj[headers[i]!] = row[i] ?? null;
    }
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

function resolveSpreadsheetFormat(
  file: Blob & { name?: string },
  explicit?: SpreadsheetFormat,
): SpreadsheetFormat {
  if (explicit) return explicit;
  const ext = (file.name ?? '').split('.').pop()?.toLowerCase();
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'ods') return 'ods';
  if (ext === 'json') return 'json';
  return 'csv';
}

async function readWorkbookFromBlob(
  file: Blob & { name?: string },
  format: SpreadsheetFormat,
): Promise<SpreadsheetWorkbook> {
  if (format === 'xlsx') return readXlsx(new Uint8Array(await file.arrayBuffer()));
  if (format === 'ods') return readOds(new Uint8Array(await file.arrayBuffer()));
  const text = await file.text();
  if (format === 'json') return readJsonWorkbook(text);
  return { sheets: [{ name: 'Sheet1', rows: parseCsvToRows(text) }] };
}

function sheetMetrics(sheet: SpreadsheetSheet): {
  rowCount: number;
  columnCount: number;
  previewRows: CellValue[][];
} {
  let columnCount = 0;
  for (const row of sheet.rows) {
    if (row.length > columnCount) columnCount = row.length;
  }
  return {
    rowCount: sheet.rows.length,
    columnCount,
    previewRows: sheet.rows.slice(0, 10),
  };
}

export async function inspectSpreadsheet(
  file: Blob & { name?: string },
  inputFormat?: SpreadsheetFormat,
): Promise<SpreadsheetInspectResult> {
  const format = resolveSpreadsheetFormat(file, inputFormat);
  const workbook = await readWorkbookFromBlob(file, format);
  const firstSheet = workbook.sheets[0] ?? { name: 'Sheet1', rows: [] };
  const metrics = sheetMetrics(firstSheet);
  return {
    format,
    sheetNames: workbook.sheets.map((s) => s.name),
    ...metrics,
  };
}

export async function convertSpreadsheet(
  file: Blob & { name?: string },
  options: SpreadsheetConvertOptions,
): Promise<SpreadsheetConvertResult> {
  const inFormat = resolveSpreadsheetFormat(file, options.inputFormat);
  const outFormat = options.outputFormat;
  const workbook = await readWorkbookFromBlob(file, inFormat);
  const sheetNames = workbook.sheets.map((s) => s.name);
  const selectedSheetIndex = Math.min(
    Math.max(0, options.sheetIndex ?? 0),
    Math.max(0, workbook.sheets.length - 1),
  );
  const selectedSheet = workbook.sheets[selectedSheetIndex] ?? { name: 'Sheet1', rows: [] };
  const metrics = sheetMetrics(selectedSheet);

  let blob: Blob;
  if (outFormat === 'xlsx') {
    const out = writeXlsx(workbook);
    const copy = new Uint8Array(out.byteLength);
    copy.set(out);
    blob = new Blob([copy.buffer], { type: MIME_BY_FORMAT.xlsx });
  } else if (outFormat === 'ods') {
    const out = writeOds(workbook);
    const copy = new Uint8Array(out.byteLength);
    copy.set(out);
    blob = new Blob([copy.buffer], { type: MIME_BY_FORMAT.ods });
  } else if (outFormat === 'json') {
    blob = new Blob([writeJsonFromSheet(selectedSheet)], { type: MIME_BY_FORMAT.json });
  } else {
    blob = new Blob([writeCsvFromSheet(selectedSheet)], { type: MIME_BY_FORMAT.csv });
  }

  return {
    blob,
    sheetNames,
    selectedSheetIndex,
    ...metrics,
  };
}
