// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

export type StructuredDataFormat = 'json' | 'yaml' | 'xml';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_SANITIZE_DEPTH = 64;

function sanitizeDataValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_SANITIZE_DEPTH) {
    throw new Error(`Input data exceeds maximum nesting depth (${MAX_SANITIZE_DEPTH}).`);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDataValue(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      clean[key] = sanitizeDataValue(val, depth + 1);
    }
    return clean;
  }
  return value;
}

function createSafeXmlParser(): XMLParser {
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    processEntities: false,
    parseTagValue: true,
    parseAttributeValue: true,
    trimValues: true,
    allowBooleanAttributes: true,
  });
}

function createXmlBuilder(): XMLBuilder {
  return new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: true,
    indentBy: '  ',
    suppressEmptyNode: false,
    processEntities: false,
  });
}

function wrapForXml(value: unknown, rootName = 'root'): Record<string, unknown> {
  const sanitized = sanitizeDataValue(value);
  if (Array.isArray(sanitized)) {
    return { [rootName]: { item: sanitized } };
  }
  if (sanitized && typeof sanitized === 'object') {
    const keys = Object.keys(sanitized as Record<string, unknown>);
    if (keys.length === 1 && !keys[0]!.startsWith('@_')) {
      return sanitized as Record<string, unknown>;
    }
    return { [rootName]: sanitized };
  }
  return { [rootName]: sanitized ?? '' };
}

function parseJsonSafe(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Input JSON is empty.');
  return sanitizeDataValue(JSON.parse(trimmed));
}

function parseYamlSafe(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Input YAML is empty.');
  return sanitizeDataValue(parseYaml(trimmed));
}

function parseXmlSafe(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Input XML is empty.');
  if (/<!DOCTYPE|<!ENTITY/i.test(trimmed)) {
    // Strip DOCTYPE/ENTITY declarations (including internal [...] DTD subsets) in addition to processEntities: false.
    const stripped = trimmed
      .replace(/<!DOCTYPE\s+[^[>]*\[[\s\S]*?\]\s*>/gi, '')
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/<!ENTITY[^>]*>/gi, '');
    const parser = createSafeXmlParser();
    return sanitizeDataValue(parser.parse(stripped));
  }
  const parser = createSafeXmlParser();
  return sanitizeDataValue(parser.parse(trimmed));
}

export function jsonToYaml(jsonText: string): string {
  return stringifyYaml(parseJsonSafe(jsonText), { indent: 2 });
}

export function yamlToJson(yamlText: string): string {
  return JSON.stringify(parseYamlSafe(yamlText), null, 2);
}

export function jsonToXml(jsonText: string, rootName = 'root'): string {
  const builder = createXmlBuilder();
  const xmlBody = builder.build(wrapForXml(parseJsonSafe(jsonText), rootName));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xmlBody}`;
}

export function xmlToJson(xmlText: string): string {
  return JSON.stringify(parseXmlSafe(xmlText), null, 2);
}

export function yamlToXml(yamlText: string, rootName = 'root'): string {
  const builder = createXmlBuilder();
  const xmlBody = builder.build(wrapForXml(parseYamlSafe(yamlText), rootName));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xmlBody}`;
}

export function xmlToYaml(xmlText: string): string {
  return stringifyYaml(parseXmlSafe(xmlText), { indent: 2 });
}

export function convertStructuredData(
  input: string,
  from: StructuredDataFormat,
  to: StructuredDataFormat,
): string {
  const data =
    from === 'json'
      ? parseJsonSafe(input)
      : from === 'yaml'
        ? parseYamlSafe(input)
        : parseXmlSafe(input);

  if (to === 'json') return JSON.stringify(data, null, 2);
  if (to === 'yaml') return stringifyYaml(data, { indent: 2 });
  const builder = createXmlBuilder();
  return `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build(wrapForXml(data))}`;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function jsonToCsv(jsonText: string): string {
  const parsed: unknown = parseJsonSafe(jsonText);
  const rows: Record<string, unknown>[] = Array.isArray(parsed)
    ? parsed.map((item) =>
        item && typeof item === 'object' ? (item as Record<string, unknown>) : { value: item },
      )
    : parsed && typeof parsed === 'object'
      ? [parsed as Record<string, unknown>]
      : [{ value: parsed }];

  if (rows.length === 0) return '';

  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return lines.join('\n');
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i]!;
    const next = csvText[i + 1];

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
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function csvToJson(csvText: string): string {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return '[]';
  const headers = rows[0]!;
  const items = rows.slice(1).map((cols) => {
    const obj: Record<string, string> = Object.create(null) as Record<string, string>;
    for (let i = 0; i < headers.length; i += 1) {
      const key = headers[i] || `column_${i + 1}`;
      if (DANGEROUS_KEYS.has(key)) continue;
      obj[key] = cols[i] ?? '';
    }
    return obj;
  });
  return JSON.stringify(items, null, 2);
}

export function srtToVtt(srtText: string): string {
  const normalized = srtText.replace(/\r\n/g, '\n').trim();
  const converted = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})(\s+-->\s+)(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2$3$4.$5',
  );
  return `WEBVTT\n\n${converted}\n`;
}

export function vttToSrt(vttText: string): string {
  const withoutHeader = vttText
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n*/i, '')
    .trim();
  const blocks = withoutHeader.split(/\n{2,}/).filter(Boolean);
  return blocks
    .map((block, index) => {
      const fixed = block.replace(
        /(\d{2}:\d{2}:\d{2})\.(\d{3})(\s+-->\s+)(\d{2}:\d{2}:\d{2})\.(\d{3})/g,
        '$1,$2$3$4,$5',
      );
      const firstLine = fixed.split('\n')[0] ?? '';
      return /^\d+$/.test(firstLine.trim()) ? fixed : `${index + 1}\n${fixed}`;
    })
    .join('\n\n');
}
