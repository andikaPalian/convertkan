// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { HOME_TOOLS, filterHomeTools } from '../app/lib/tool-catalog';

describe('tool-catalog filterHomeTools', () => {
  it('returns all tools when category is all and query is empty', () => {
    const result = filterHomeTools(HOME_TOOLS, { category: 'all', query: '', lang: 'en' });
    expect(result.length).toBe(HOME_TOOLS.length);
  });

  it('filters strictly by category when query is empty', () => {
    const pdfTools = filterHomeTools(HOME_TOOLS, { category: 'pdf', query: '', lang: 'en' });
    expect(pdfTools.length).toBeGreaterThan(0);
    expect(pdfTools.every((tool) => tool.category === 'pdf')).toBe(true);
  });

  it('matches Indonesian and English keywords regardless of active tab', () => {
    const ktp = filterHomeTools(HOME_TOOLS, { category: 'media', query: 'ktp', lang: 'id' });
    expect(ktp.some((tool) => tool.path === '/tools/watermark-id')).toBe(true);

    const target200 = filterHomeTools(HOME_TOOLS, { category: 'all', query: '200kb', lang: 'en' });
    expect(target200.some((tool) => tool.path === '/compress/pdf-200kb')).toBe(true);

    const ocr = filterHomeTools(HOME_TOOLS, { category: 'all', query: 'ocr', lang: 'en' });
    expect(ocr.some((tool) => tool.path === '/tools/ocr')).toBe(true);

    const mp3 = filterHomeTools(HOME_TOOLS, { category: 'all', query: 'mp3', lang: 'id' });
    expect(mp3.some((tool) => tool.path === '/convert/audio')).toBe(true);

    const excel = filterHomeTools(HOME_TOOLS, { category: 'all', query: 'excel', lang: 'en' });
    expect(excel.some((tool) => tool.path === '/convert/spreadsheet')).toBe(true);
  });

  it('returns empty array when no tool matches', () => {
    const result = filterHomeTools(HOME_TOOLS, {
      category: 'all',
      query: 'zzzznotatool',
      lang: 'en',
    });
    expect(result).toEqual([]);
  });
});
