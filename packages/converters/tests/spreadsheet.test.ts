// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  convertSpreadsheet,
  inspectSpreadsheet,
  readOds,
  readXlsx,
  writeOds,
  writeXlsx,
} from '../src';

describe('spreadsheet engine (XLSX <-> ODS <-> CSV <-> JSON)', () => {
  it('round-trips multi-sheet workbook with numbers, booleans, XML entities, and sparse cells across XLSX and ODS', () => {
    const workbook = {
      sheets: [
        {
          name: 'Orders & Invoices',
          rows: [
            ['Name', 'Amount', 'Paid', 'Note'],
            ['A & B <Co>', 1250.5, true, null, 'Sparse E2'],
            ['Quote "test"', 0, false, 'line1\nline2'],
          ],
        },
        {
          name: 'Summary',
          rows: [
            ['Metric', 'Value'],
            ['Total', 1250.5],
          ],
        },
      ],
    };

    const xlsxBytes = writeXlsx(workbook);
    const fromXlsx = readXlsx(xlsxBytes);
    expect(fromXlsx.sheets.map((s) => s.name)).toEqual(['Orders & Invoices', 'Summary']);
    expect(fromXlsx.sheets[0]!.rows[0]).toEqual(['Name', 'Amount', 'Paid', 'Note']);
    expect(fromXlsx.sheets[0]!.rows[1]).toEqual(['A & B <Co>', 1250.5, true, null, 'Sparse E2']);
    expect(fromXlsx.sheets[0]!.rows[2]).toEqual(['Quote "test"', 0, false, 'line1\nline2']);
    expect(fromXlsx.sheets[1]!.rows[1]).toEqual(['Total', 1250.5]);

    const odsBytes = writeOds(fromXlsx);
    const odsZip = unzipSync(odsBytes);
    expect(odsZip.mimetype).toBeDefined();
    expect(new TextDecoder().decode(odsZip.mimetype)).toBe(
      'application/vnd.oasis.opendocument.spreadsheet',
    );

    const fromOds = readOds(odsBytes);
    expect(fromOds.sheets.map((s) => s.name)).toEqual(['Orders & Invoices', 'Summary']);
    expect(fromOds.sheets[0]!.rows[1]).toEqual(['A & B <Co>', 1250.5, true, null, 'Sparse E2']);
    expect(fromOds.sheets[1]!.rows[1]).toEqual(['Total', 1250.5]);
  });

  it('converts XLSX -> CSV/JSON with sheetIndex selection and CSV -> XLSX', async () => {
    const xlsxBytes = writeXlsx({
      sheets: [
        { name: 'First', rows: [['a'], [1]] },
        { name: 'Second', rows: [['city', 'pop'], ['Jakarta, ID', 11000000]] },
      ],
    });
    const copy = new Uint8Array(xlsxBytes.byteLength);
    copy.set(xlsxBytes);
    const xlsxFile = new Blob([copy.buffer]) as Blob & { name: string };
    xlsxFile.name = 'multi.xlsx';

    const info = await inspectSpreadsheet(xlsxFile, 'xlsx');
    expect(info.sheetNames).toEqual(['First', 'Second']);

    const csvRes = await convertSpreadsheet(xlsxFile, {
      inputFormat: 'xlsx',
      outputFormat: 'csv',
      sheetIndex: 1,
    });
    const csvText = await csvRes.blob.text();
    expect(csvText).toBe('city,pop\n"Jakarta, ID",11000000');

    const jsonRes = await convertSpreadsheet(xlsxFile, {
      inputFormat: 'xlsx',
      outputFormat: 'json',
      sheetIndex: 1,
    });
    expect(JSON.parse(await jsonRes.blob.text())).toEqual([
      { city: 'Jakarta, ID', pop: 11000000 },
    ]);

    const backToXlsx = await convertSpreadsheet(csvRes.blob, {
      inputFormat: 'csv',
      outputFormat: 'xlsx',
    });
    const roundTripped = readXlsx(new Uint8Array(await backToXlsx.blob.arrayBuffer()));
    expect(roundTripped.sheets[0]!.rows).toEqual([
      ['city', 'pop'],
      ['Jakarta, ID', '11000000'],
    ]);
  });

  it('decodes XLSX sharedStrings (including rich text) and Excel date style serials', () => {
    const archive = zipSync({
      'xl/workbook.xml': strToU8(
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Dates" sheetId="1" r:id="rId1"/></sheets></workbook>',
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      'xl/sharedStrings.xml': strToU8(
        '<?xml version="1.0"?><sst><si><t>Event</t></si><si><r><t>Launch </t></r><r><t>Day</t></r></si></sst>',
      ),
      'xl/styles.xml': strToU8(
        '<?xml version="1.0"?><styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        '<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" s="1"><v>46380</v></c><c r="D2"><v>42</v></c></row></sheetData></worksheet>',
      ),
    });

    const wb = readXlsx(archive);
    expect(wb.sheets[0]!.rows[0]).toEqual(['Event', 'Launch Day']);
    expect(wb.sheets[0]!.rows[1]).toEqual(['2026-12-24', null, null, 42]);
  });

  it('skips massive LibreOffice empty row/column repeats in ODS without OOM', () => {
    const contentXml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">' +
      '<office:body><office:spreadsheet>' +
      '<table:table table:name="Sheet1">' +
      '<table:table-row><table:table-cell office:value-type="string"><text:p>Hello</text:p></table:table-cell><table:table-cell table:number-columns-repeated="16384"/></table:table-row>' +
      '<table:table-row table:number-rows-repeated="1048576"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>' +
      '</table:table></office:spreadsheet></office:body></office:document-content>';

    const ods = zipSync({
      mimetype: [strToU8('application/vnd.oasis.opendocument.spreadsheet'), { level: 0 }],
      'content.xml': strToU8(contentXml),
    });

    const wb = readOds(ods);
    expect(wb.sheets[0]!.rows).toEqual([['Hello']]);
  });

  it('rejects zip-bomb spreadsheet archives exceeding compression ratio limit', () => {
    // 2 MB of zeroes compresses to just a few KB (> 120x ratio).
    const bombPayload = new Uint8Array(2 * 1024 * 1024);
    const bombZip = zipSync({ 'content.xml': bombPayload }, { level: 9 });
    expect(() => readOds(bombZip)).toThrow(/compression ratio/i);
  });
});
