// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function jsonToCsv(jsonText: string): string {
  const parsed: unknown = JSON.parse(jsonText);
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
    const obj: Record<string, string> = {};
    for (let i = 0; i < headers.length; i += 1) {
      const key = headers[i] || `column_${i + 1}`;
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
