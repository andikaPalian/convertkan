// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  convertDocx,
  docxToHtml,
  docxToMarkdown,
  docxToText,
  readDocx,
} from '../src';

function buildTestDocx(): Uint8Array {
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<w:body>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Project Brief</w:t></w:r></w:p>' +
    '<w:p>' +
    '<w:r><w:t xml:space="preserve">Hello </w:t></w:r>' +
    '<w:r><w:rPr><w:b/></w:rPr><w:t>bold</w:t></w:r>' +
    '<w:r><w:t xml:space="preserve"> and </w:t></w:r>' +
    '<w:r><w:rPr><w:i/></w:rPr><w:t>italic</w:t></w:r>' +
    '<w:r><w:t xml:space="preserve"> and </w:t></w:r>' +
    '<w:r><w:rPr><w:strike/></w:rPr><w:t>old</w:t></w:r>' +
    '<w:r><w:t xml:space="preserve"> </w:t></w:r>' +
    '<w:hyperlink r:id="rIdSafe"><w:r><w:t>Site</w:t></w:r></w:hyperlink>' +
    '<w:r><w:t xml:space="preserve"> </w:t></w:r>' +
    '<w:hyperlink r:id="rIdEvil"><w:r><w:t>Trap</w:t></w:r></w:hyperlink>' +
    '</w:p>' +
    '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Bullet item</w:t></w:r></w:p>' +
    '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t>First step</w:t></w:r></w:p>' +
    '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t>Second step</w:t></w:r></w:p>' +
    '<w:tbl>' +
    '<w:tr><w:tc><w:p><w:r><w:t>Col A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Col | B</w:t></w:r></w:p></w:tc></w:tr>' +
    '<w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>&lt;script&gt;alert(1)&lt;/script&gt;</w:t></w:r></w:p></w:tc></w:tr>' +
    '</w:tbl>' +
    '<w:p><w:r><w:t>After table</w:t></w:r></w:p>' +
    '</w:body></w:document>';

  const relsXml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rIdSafe" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://convertkan.com/"/>' +
    '<Relationship Id="rIdEvil" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)"/>' +
    '</Relationships>';

  const numberingXml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:abstractNum w:abstractNumId="10"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>' +
    '<w:abstractNum w:abstractNumId="20"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>' +
    '<w:num w:numId="1"><w:abstractNumId w:val="10"/></w:num>' +
    '<w:num w:numId="2"><w:abstractNumId w:val="20"/></w:num>' +
    '</w:numbering>';

  return zipSync({
    'word/document.xml': strToU8(documentXml),
    'word/_rels/document.xml.rels': strToU8(relsXml),
    'word/numbering.xml': strToU8(numberingXml),
  });
}

describe('DOCX engine (DOCX -> TXT / HTML / Markdown)', () => {
  it('preserves block order, formatting, lists, tables, and safe links', () => {
    const doc = readDocx(buildTestDocx());
    expect(doc.blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'list-item',
      'list-item',
      'list-item',
      'table',
      'paragraph',
    ]);
    expect(doc.tableCount).toBe(1);
    expect(doc.wordCount).toBeGreaterThan(10);

    const md = docxToMarkdown(doc);
    expect(md).toContain('# Project Brief');
    expect(md).toContain('**bold**');
    expect(md).toContain('*italic*');
    expect(md).toContain('~~old~~');
    expect(md).toContain('[Site](https://convertkan.com/)');
    expect(md).not.toContain('javascript:');
    expect(md).toContain('- Bullet item');
    expect(md).toContain('1. First step');
    expect(md).toContain('2. Second step');
    expect(md).toContain('| Col A | Col \\| B |');
    expect(md.indexOf('Col A')).toBeLessThan(md.indexOf('After table'));

    const txt = docxToText(doc);
    expect(txt).toContain('Project Brief');
    expect(txt).toContain('- Bullet item');
    expect(txt).toContain('1. First step');
    expect(txt).toContain('Col A\tCol | B');
  });

  it('escapes raw HTML and strips dangerous hyperlink schemes in HTML output', () => {
    const html = docxToHtml(readDocx(buildTestDocx()));
    expect(html).toContain('<h1>Project Brief</h1>');
    expect(html).toContain('<a href="https://convertkan.com/" rel="noopener noreferrer">Site</a>');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('<ul>');
    expect(html).toContain('<ol>');
  });

  it('converts Blob via convertDocx helper', async () => {
    const raw = buildTestDocx();
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    const res = await convertDocx(new Blob([copy.buffer]), { outputFormat: 'md' });
    expect(res.outputFormat).toBe('md');
    expect(res.text).toContain('# Project Brief');
    expect(res.blob.size).toBeGreaterThan(20);
  });

  it('rejects zip-bomb DOCX archives exceeding compression ratio limit', () => {
    const bomb = zipSync({ 'word/document.xml': new Uint8Array(2 * 1024 * 1024) }, { level: 9 });
    expect(() => readDocx(bomb)).toThrow(/compression ratio/i);
  });
});
