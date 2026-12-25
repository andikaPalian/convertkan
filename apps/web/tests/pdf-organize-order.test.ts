// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import {
  isOrganizeModified,
  reorderOrganizePages,
  rotatePageItem,
  type OrganizePageItem,
} from '../app/components/PdfOrganizeBoard';

function makePage(pageIndex: number, rotationDelta: 0 | 90 | 180 | 270 = 0): OrganizePageItem {
  return {
    id: `page-${pageIndex}`,
    pageIndex,
    pageNumber: pageIndex + 1,
    dataUrl: `data:image/png;base64,p${pageIndex}`,
    width: 100,
    height: 140,
    rotationDelta,
    visualRotation: rotationDelta,
  };
}

describe('PdfOrganizeBoard helpers', () => {
  it('reorders pages forward and backward without mutating input', () => {
    const items = [makePage(0), makePage(1), makePage(2), makePage(3)];

    const forward = reorderOrganizePages(items, 0, 2);
    expect(forward.map((p) => p.id)).toEqual(['page-1', 'page-2', 'page-0', 'page-3']);
    expect(items.map((p) => p.id)).toEqual(['page-0', 'page-1', 'page-2', 'page-3']);

    const backward = reorderOrganizePages(items, 3, 1);
    expect(backward.map((p) => p.id)).toEqual(['page-0', 'page-3', 'page-1', 'page-2']);
  });

  it('returns an equivalent copy for same-index or out-of-bounds moves', () => {
    const items = [makePage(0), makePage(1)];

    expect(reorderOrganizePages(items, 1, 1).map((p) => p.id)).toEqual(['page-0', 'page-1']);
    expect(reorderOrganizePages(items, -1, 1).map((p) => p.id)).toEqual(['page-0', 'page-1']);
    expect(reorderOrganizePages(items, 0, 5).map((p) => p.id)).toEqual(['page-0', 'page-1']);
  });

  it('detects reorder, rotation, and deletion modifications', () => {
    const initial = [makePage(0), makePage(1), makePage(2)];

    expect(isOrganizeModified([makePage(0), makePage(1), makePage(2)], initial)).toBe(false);
    expect(isOrganizeModified(reorderOrganizePages(initial, 0, 1), initial)).toBe(true);
    expect(isOrganizeModified([makePage(0, 90), makePage(1), makePage(2)], initial)).toBe(true);
    expect(isOrganizeModified([makePage(0), makePage(2)], initial)).toBe(true);
  });

  it('rotates monotonically while wrapping rotationDelta at 360', () => {
    const initial = makePage(0);
    const r1 = rotatePageItem(initial);
    const r2 = rotatePageItem(r1);
    const r3 = rotatePageItem(r2);
    const r4 = rotatePageItem(r3);

    expect([r1.visualRotation, r2.visualRotation, r3.visualRotation, r4.visualRotation]).toEqual([
      90, 180, 270, 360,
    ]);
    expect([r1.rotationDelta, r2.rotationDelta, r3.rotationDelta, r4.rotationDelta]).toEqual([
      90, 180, 270, 0,
    ]);
    expect(isOrganizeModified([r4], [initial])).toBe(false);
  });
});
