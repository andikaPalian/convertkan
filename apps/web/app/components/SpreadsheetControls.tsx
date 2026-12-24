// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { Badge } from '@convertkan/ui';
import type { SpreadsheetFormat, SpreadsheetInspectResult } from '@convertkan/converters';
import type { SupportedLang } from '../lib/i18n';

export function SpreadsheetControls({
  lang,
  outputFormat,
  onOutputFormatChange,
  sheetIndex,
  onSheetIndexChange,
  inspect,
  inspecting,
}: {
  lang: SupportedLang;
  outputFormat: SpreadsheetFormat;
  onOutputFormatChange: (format: SpreadsheetFormat) => void;
  sheetIndex: number;
  onSheetIndexChange: (index: number) => void;
  inspect?: SpreadsheetInspectResult;
  inspecting: boolean;
}) {
  const isId = lang === 'id';
  const showSheetPicker =
    inspect && inspect.sheetNames.length > 1 && (outputFormat === 'csv' || outputFormat === 'json');

  return (
    <div className="space-y-4 text-sm">
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Format output' : 'Output format'}
        </span>
        <select
          aria-label={isId ? 'Format output spreadsheet' : 'Spreadsheet output format'}
          value={outputFormat}
          onChange={(e) => onOutputFormatChange(e.target.value as SpreadsheetFormat)}
          className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
        >
          <option value="xlsx">XLSX (Excel)</option>
          <option value="ods">ODS (LibreOffice / Calc)</option>
          <option value="csv">CSV (Comma-Separated)</option>
          <option value="json">JSON (Array of Objects)</option>
        </select>
      </label>

      {inspecting ? (
        <p className="text-xs text-secondary">
          {isId ? 'Membaca struktur workbook secara lokal…' : 'Inspecting workbook locally…'}
        </p>
      ) : null}

      {inspect ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="neutral">
              {inspect.sheetNames.length}{' '}
              {inspect.sheetNames.length === 1 ? 'sheet' : 'sheets'}
            </Badge>
            <Badge tone="neutral">
              {inspect.rowCount} {isId ? 'baris' : 'rows'}
            </Badge>
            <Badge tone="neutral">
              {inspect.columnCount} {isId ? 'kolom' : 'cols'}
            </Badge>
          </div>

          {showSheetPicker ? (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-secondary">
                {isId ? 'Sheet yang diekspor (CSV/JSON)' : 'Sheet to export (CSV/JSON)'}
              </span>
              <select
                aria-label={isId ? 'Pilih sheet' : 'Select sheet'}
                value={sheetIndex}
                onChange={(e) => onSheetIndexChange(Number(e.target.value))}
                className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
              >
                {inspect.sheetNames.map((name, idx) => (
                  <option key={`${name}-${idx}`} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {inspect.previewRows.length > 0 ? (
            <div className="space-y-1">
              <span className="text-xs font-semibold text-secondary">
                {isId ? 'Pratinjau (maks. 10 baris pertama)' : 'Preview (first 10 rows)'}
              </span>
              <div className="max-h-56 overflow-auto rounded-lg border border-ink bg-canvas">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody>
                    {inspect.previewRows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className={rIdx === 0 ? 'bg-subtle font-semibold text-primary' : 'border-t border-border-subtle text-secondary'}
                      >
                        {Array.from({ length: Math.min(inspect.columnCount, 12) }).map((_, cIdx) => {
                          const cell = row[cIdx];
                          const text = cell === null || cell === undefined ? '' : String(cell);
                          return (
                            <td
                              key={cIdx}
                              className="max-w-[160px] truncate whitespace-nowrap border-r border-border-subtle px-2 py-1 last:border-r-0"
                            >
                              {text}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="text-[11px] text-secondary">
        {isId
          ? 'Konversi XLSX ↔ ODS mempertahankan semua sheet. Untuk CSV/JSON, satu sheet dipilih.'
          : 'XLSX ↔ ODS preserves all sheets. CSV/JSON exports the selected sheet.'}
      </p>
    </div>
  );
}
