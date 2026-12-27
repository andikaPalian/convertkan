// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  CircleNotch,
  DotsSixVertical,
  MagnifyingGlassPlus,
  Minus,
  Play,
  Plus,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import {
  openPdfPreviewSession,
  type PdfPreviewSession,
  type PdfThumbnailItem,
} from '@convertkan/converters';
import { Badge, Button } from '@convertkan/ui';
import { useBodyScrollLock } from '../lib/scroll-lock';
import type { SupportedLang } from '../lib/i18n';

export type OrganizePageItem = PdfThumbnailItem & {
  id: string;
  rotationDelta: 0 | 90 | 180 | 270;
  visualRotation: number;
};

export function rotatePageItem(item: OrganizePageItem): OrganizePageItem {
  const nextVisual = item.visualRotation + 90;
  const rotationDelta = (((nextVisual % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  return {
    ...item,
    rotationDelta,
    visualRotation: nextVisual,
  };
}

export function computePreviewFitSize(
  stageWidth: number,
  stageHeight: number,
  pageWidth: number,
  pageHeight: number,
  rotationDelta: 0 | 90 | 180 | 270,
): {
  visualWidth: number;
  visualHeight: number;
  imgWidth: number;
  imgHeight: number;
} {
  const safeStageW = Math.max(1, stageWidth);
  const safeStageH = Math.max(1, stageHeight);
  const srcW = Math.max(1, pageWidth);
  const srcH = Math.max(1, pageHeight);
  const isQuarterTurn = rotationDelta === 90 || rotationDelta === 270;
  const rotW = isQuarterTurn ? srcH : srcW;
  const rotH = isQuarterTurn ? srcW : srcH;
  const scale = Math.min(safeStageW / rotW, safeStageH / rotH);
  const visualWidth = Math.max(1, Math.round(rotW * scale));
  const visualHeight = Math.max(1, Math.round(rotH * scale));
  return {
    visualWidth,
    visualHeight,
    imgWidth: isQuarterTurn ? visualHeight : visualWidth,
    imgHeight: isQuarterTurn ? visualWidth : visualHeight,
  };
}

export function reorderOrganizePages<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return [...items];
  next.splice(toIndex, 0, moved);
  return next;
}

export function isOrganizeModified(
  current: readonly OrganizePageItem[],
  initial: readonly OrganizePageItem[],
): boolean {
  if (current.length !== initial.length) return true;
  for (let i = 0; i < current.length; i++) {
    const a = current[i]!;
    const b = initial[i]!;
    if (a.id !== b.id || a.rotationDelta !== b.rotationDelta) return true;
  }
  return false;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface DragSession {
  id: string;
  initialOrder: OrganizePageItem[];
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  active: boolean;
  lastSwapAt: number;
  holdTimer: ReturnType<typeof setTimeout> | null;
  startIndex: number;
  reducedMotion: boolean;
}

export interface PdfOrganizeBoardProps {
  lang: SupportedLang;
  file: File;
  pages: OrganizePageItem[];
  initialPages: OrganizePageItem[];
  loading: boolean;
  busy: boolean;
  progressLabel: string;
  onChange: (next: OrganizePageItem[]) => void;
  onReplaceFile: (file: File) => void;
  onClear: () => void;
  onRun: () => void;
}

const TOUCH_HOLD_MS = 140;
const MOUSE_DRAG_THRESHOLD_PX = 6;
const TOUCH_CANCEL_MOVE_PX = 8;
const SWAP_COOLDOWN_MS = 100;
const AUTOSCROLL_EDGE_PX = 76;
const AUTOSCROLL_MAX_SPEED = 14;
const PREVIEW_ZOOM_MIN = 1;
const PREVIEW_ZOOM_MAX = 3;
const PREVIEW_ZOOM_STEP = 0.5;
const PREVIEW_DOUBLE_TAP_ZOOM = 2.2;
const PREVIEW_SWIPE_MIN_PX = 48;

function clampPreviewZoom(value: number): number {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, Math.round(value * 100) / 100));
}

function getTouchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

export function PdfOrganizeBoard({
  lang,
  file,
  pages,
  initialPages,
  loading,
  busy,
  progressLabel,
  onChange,
  onReplaceFile,
  onClear,
  onRun,
}: PdfOrganizeBoardProps) {
  const isId = lang === 'id';
  const modified = isOrganizeModified(pages, initialPages);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const rafRef = useRef<number | null>(null);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overlaySize, setOverlaySize] = useState<{ width: number; height: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [previewPageId, setPreviewPageId] = useState<string | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: Math.max(1, window.innerWidth - 16), height: Math.max(1, window.innerHeight - 140) }
      : { width: 344, height: 640 },
  );
  const stageRef = useRef<HTMLDivElement>(null);
  const previewZoomRef = useRef(1);
  previewZoomRef.current = previewZoom;
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const previewInFlightRef = useRef<Map<string, Promise<string>>>(new Map());
  const previewSessionRef = useRef<{ file: File; promise: Promise<PdfPreviewSession> } | null>(null);
  const gestureRef = useRef<{
    pinching: boolean;
    pinchStartDist: number;
    pinchStartZoom: number;
    pinchAnchorX: number;
    pinchAnchorY: number;
    swipeStartX: number;
    swipeStartY: number;
    swipeValid: boolean;
    lastTapAt: number;
    lastTouchDoubleTapAt: number;
    lastGestureAt: number;
  }>({
    pinching: false,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    pinchAnchorX: 0,
    pinchAnchorY: 0,
    swipeStartX: 0,
    swipeStartY: 0,
    swipeValid: false,
    lastTapAt: 0,
    lastTouchDoubleTapAt: 0,
    lastGestureAt: 0,
  });

  const draggedItem = draggingId ? pages.find((p) => p.id === draggingId) ?? null : null;
  const previewIndex = previewPageId ? pages.findIndex((p) => p.id === previewPageId) : -1;
  const previewPage = previewIndex >= 0 ? pages[previewIndex]! : null;
  const previewOpen = Boolean(previewPage);
  const previewPageIndex = previewPage?.pageIndex ?? null;

  const previewFit = previewPage
    ? computePreviewFitSize(
        stageSize.width,
        stageSize.height,
        previewPage.width,
        previewPage.height,
        previewPage.rotationDelta,
      )
    : null;

  const previewIndexRef = useRef(previewIndex);
  previewIndexRef.current = previewIndex;

  const destroyPreviewSession = useCallback(() => {
    const activeSession = previewSessionRef.current;
    previewSessionRef.current = null;
    previewInFlightRef.current.clear();
    if (activeSession) {
      void activeSession.promise.then((session) => session.destroy()).catch(() => {});
    }
  }, []);

  const loadPreviewDataUrl = useCallback((targetFile: File, targetPageIndex: number): Promise<string> => {
    const cacheKey = String(targetPageIndex);
    const cached = previewCacheRef.current.get(cacheKey);
    if (cached) return Promise.resolve(cached);

    const inFlight = previewInFlightRef.current.get(cacheKey);
    if (inFlight) return inFlight;

    let entry = previewSessionRef.current;
    if (!entry || entry.file !== targetFile) {
      if (entry) {
        void entry.promise.then((session) => session.destroy()).catch(() => {});
      }
      const promise = openPdfPreviewSession(targetFile).catch((err) => {
        if (previewSessionRef.current?.promise === promise) {
          previewSessionRef.current = null;
        }
        throw err;
      });
      entry = { file: targetFile, promise };
      previewSessionRef.current = entry;
    }

    const requestPromise = entry.promise
      .then((session) => session.renderPage(targetPageIndex, 2.4, 0))
      .then((dataUrl) => {
        const cache = previewCacheRef.current;
        if (cache.size >= 12) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) cache.delete(oldestKey);
        }
        cache.set(cacheKey, dataUrl);
        return dataUrl;
      })
      .finally(() => {
        previewInFlightRef.current.delete(cacheKey);
      });

    previewInFlightRef.current.set(cacheKey, requestPromise);
    return requestPromise;
  }, []);

  // Clear cached previews whenever the source PDF file changes
  useEffect(() => {
    destroyPreviewSession();
    previewCacheRef.current.clear();
    setPreviewPageId(null);
    setPreviewSrc(null);
    setPreviewLoading(false);
    setPreviewZoom(1);
  }, [destroyPreviewSession, file]);

  // Destroy the shared PDF.js document session whenever the lightbox closes or unmounts
  useEffect(() => {
    if (!previewOpen) {
      destroyPreviewSession();
    }
    return () => {
      destroyPreviewSession();
    };
  }, [destroyPreviewSession, file, previewOpen]);

  // Reset zoom and scroll position whenever switching preview pages
  useEffect(() => {
    setPreviewZoom(1);
    const stage = stageRef.current;
    if (stage) {
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    }
  }, [previewPageId]);

  // Track inner available stage size so PDF pages fill the mobile/desktop viewport cleanly
  useEffect(() => {
    if (!previewOpen) return;
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const style = window.getComputedStyle(stage);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const width = Math.max(1, Math.floor(stage.clientWidth - padX));
      const height = Math.max(1, Math.floor(stage.clientHeight - padY));
      setStageSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [previewOpen]);

  // Render high-resolution preview on demand using the shared session and prefetch neighbors
  useEffect(() => {
    if (!previewOpen || previewPageIndex === null) {
      setPreviewSrc(null);
      setPreviewLoading(false);
      return;
    }
    const cached = previewCacheRef.current.get(String(previewPageIndex));
    if (cached) {
      setPreviewSrc(cached);
      setPreviewLoading(false);
    } else {
      setPreviewSrc(null);
      setPreviewLoading(true);
    }

    let active = true;
    void loadPreviewDataUrl(file, previewPageIndex)
      .then((dataUrl) => {
        if (!active) return;
        setPreviewSrc(dataUrl);
      })
      .catch(() => {
        // Keep thumbnail fallback visible if high-res render fails
      })
      .finally(() => {
        if (!active) return;
        setPreviewLoading(false);
        const idx = previewIndexRef.current;
        const list = pagesRef.current;
        const neighborIndices = [list[idx + 1]?.pageIndex, list[idx - 1]?.pageIndex];
        for (const neighbor of neighborIndices) {
          if (typeof neighbor === 'number') {
            void loadPreviewDataUrl(file, neighbor).catch(() => {});
          }
        }
      });

    return () => {
      active = false;
    };
  }, [file, loadPreviewDataUrl, previewOpen, previewPageIndex]);

  const applyZoomAtPoint = useCallback((nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const nextZoom = clampPreviewZoom(nextZoomRaw);
    const prevZoom = previewZoomRef.current;
    if (nextZoom === prevZoom) return;
    const stage = stageRef.current;
    let relX = 0.5;
    let relY = 0.5;
    if (stage && prevZoom > 0) {
      const rect = stage.getBoundingClientRect();
      const focusX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const focusY = clientY !== undefined ? clientY - rect.top : rect.height / 2;
      relX = Math.max(0, Math.min(1, (stage.scrollLeft + focusX) / Math.max(1, stage.scrollWidth)));
      relY = Math.max(0, Math.min(1, (stage.scrollTop + focusY) / Math.max(1, stage.scrollHeight)));
    }
    setPreviewZoom(nextZoom);
    if (nextZoom <= 1) {
      requestAnimationFrame(() => {
        const el = stageRef.current;
        if (!el) return;
        el.scrollLeft = 0;
        el.scrollTop = 0;
      });
      return;
    }
    requestAnimationFrame(() => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const focusX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const focusY = clientY !== undefined ? clientY - rect.top : rect.height / 2;
      el.scrollLeft = Math.max(0, relX * el.scrollWidth - focusX);
      el.scrollTop = Math.max(0, relY * el.scrollHeight - focusY);
    });
  }, []);

  const handleToggleDoubleTapZoom = useCallback(
    (clientX?: number, clientY?: number) => {
      const next = previewZoomRef.current > 1.05 ? 1 : PREVIEW_DOUBLE_TAP_ZOOM;
      applyZoomAtPoint(next, clientX, clientY);
    },
    [applyZoomAtPoint],
  );

  // Touch pinch-to-zoom, double-tap zoom, and horizontal swipe navigation inside lightbox
  useEffect(() => {
    if (!previewOpen) return;
    const stage = stageRef.current;
    if (!stage) return;

    const onTouchStart = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (e.touches.length === 2) {
        const t1 = e.touches[0]!;
        const t2 = e.touches[1]!;
        const dist = getTouchDistance(t1, t2);
        const rect = stage.getBoundingClientRect();
        const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
        g.pinching = true;
        g.swipeValid = false;
        g.pinchStartDist = Math.max(1, dist);
        g.pinchStartZoom = previewZoomRef.current;
        g.pinchAnchorX = (stage.scrollLeft + midX) / Math.max(1, stage.scrollWidth);
        g.pinchAnchorY = (stage.scrollTop + midY) / Math.max(1, stage.scrollHeight);
      } else if (e.touches.length === 1) {
        const t = e.touches[0]!;
        g.pinching = false;
        g.swipeStartX = t.clientX;
        g.swipeStartY = t.clientY;
        g.swipeValid = previewZoomRef.current <= 1.02;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (e.touches.length === 2 && g.pinching) {
        e.preventDefault();
        const t1 = e.touches[0]!;
        const t2 = e.touches[1]!;
        const dist = getTouchDistance(t1, t2);
        const nextZoom = clampPreviewZoom(g.pinchStartZoom * (dist / g.pinchStartDist));
        const rect = stage.getBoundingClientRect();
        const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
        setPreviewZoom(nextZoom);
        requestAnimationFrame(() => {
          const el = stageRef.current;
          if (!el) return;
          el.scrollLeft = Math.max(0, g.pinchAnchorX * el.scrollWidth - midX);
          el.scrollTop = Math.max(0, g.pinchAnchorY * el.scrollHeight - midY);
        });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (g.pinching) {
        if (e.touches.length < 2) {
          g.pinching = false;
          g.lastGestureAt = Date.now();
        }
        return;
      }
      if (e.changedTouches.length !== 1) return;
      const t = e.changedTouches[0]!;
      const dx = t.clientX - g.swipeStartX;
      const dy = t.clientY - g.swipeStartY;

      if (
        g.swipeValid &&
        previewZoomRef.current <= 1.02 &&
        Math.abs(dx) >= PREVIEW_SWIPE_MIN_PX &&
        Math.abs(dx) > Math.abs(dy) * 1.35
      ) {
        const idx = previewIndexRef.current;
        const list = pagesRef.current;
        if (dx < 0 && idx >= 0 && idx < list.length - 1) {
          g.lastGestureAt = Date.now();
          setPreviewPageId(list[idx + 1]!.id);
        } else if (dx > 0 && idx > 0) {
          g.lastGestureAt = Date.now();
          setPreviewPageId(list[idx - 1]!.id);
        }
        g.swipeValid = false;
        return;
      }

      if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && (e.target as HTMLElement | null)?.tagName === 'IMG') {
        const now = Date.now();
        if (now - g.lastTapAt < 280) {
          g.lastTapAt = 0;
          g.lastTouchDoubleTapAt = now;
          handleToggleDoubleTapZoom(t.clientX, t.clientY);
        } else {
          g.lastTapAt = now;
        }
      }
      g.swipeValid = false;
    };

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
    };
  }, [handleToggleDoubleTapZoom, previewOpen]);

  // Lock body scroll and handle keyboard shortcuts while preview modal is open
  useBodyScrollLock(Boolean(previewPage));

  useEffect(() => {
    if (!previewPage) return;

    const handleModalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPreviewPageId(null);
      } else if (e.key === 'ArrowLeft' && previewIndex > 0) {
        e.preventDefault();
        setPreviewPageId(pagesRef.current[previewIndex - 1]!.id);
      } else if (e.key === 'ArrowRight' && previewIndex < pagesRef.current.length - 1) {
        e.preventDefault();
        setPreviewPageId(pagesRef.current[previewIndex + 1]!.id);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        onChange(
          pagesRef.current.map((item) =>
            item.id === previewPage.id ? rotatePageItem(item) : item,
          ),
        );
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyZoomAtPoint(previewZoomRef.current + PREVIEW_ZOOM_STEP);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        applyZoomAtPoint(previewZoomRef.current - PREVIEW_ZOOM_STEP);
      } else if (e.key === '0') {
        e.preventDefault();
        applyZoomAtPoint(1);
      }
    };

    window.addEventListener('keydown', handleModalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleModalKeyDown);
    };
  }, [applyZoomAtPoint, onChange, previewIndex, previewPage]);

  const updateOverlayPosition = useCallback((session: DragSession) => {
    const el = overlayRef.current;
    if (!el) return;
    const x = session.pointerX - session.offsetX;
    const y = session.pointerY - session.offsetY;
    const scale = session.reducedMotion ? 1 : 1.04;
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const endDrag = useCallback(
    (restoreInitial: boolean) => {
      const session = dragRef.current;
      if (!session) return;
      if (session.holdTimer) {
        clearTimeout(session.holdTimer);
        session.holdTimer = null;
      }
      stopAutoScroll();
      dragRef.current = null;

      if (session.active) {
        if (restoreInitial) {
          onChange(session.initialOrder);
          setAnnouncement(isId ? 'Pemindahan dibatalkan.' : 'Reorder canceled.');
        } else {
          const finalIndex = pagesRef.current.findIndex((p) => p.id === session.id);
          if (finalIndex >= 0 && finalIndex !== session.startIndex) {
            setAnnouncement(
              isId
                ? `Halaman dipindahkan ke posisi ${finalIndex + 1}.`
                : `Moved page to position ${finalIndex + 1}.`,
            );
          }
        }
        setDraggingId(null);
        setOverlaySize(null);
      }
    },
    [isId, onChange, stopAutoScroll],
  );

  const performHitTestSwap = useCallback(
    (clientX: number, clientY: number) => {
      const session = dragRef.current;
      if (!session || !session.active) return;
      const now = performance.now();
      if (now - session.lastSwapAt < SWAP_COOLDOWN_MS) return;

      const currentPages = pagesRef.current;
      const fromIndex = currentPages.findIndex((p) => p.id === session.id);
      if (fromIndex < 0) return;

      let targetId: string | null = null;
      for (const [candidateId, el] of itemRefs.current.entries()) {
        if (candidateId === session.id) continue;
        const rect = el.getBoundingClientRect();
        const insetX = rect.width * 0.1;
        const insetY = rect.height * 0.1;
        if (
          clientX >= rect.left + insetX &&
          clientX <= rect.right - insetX &&
          clientY >= rect.top + insetY &&
          clientY <= rect.bottom - insetY
        ) {
          targetId = candidateId;
          break;
        }
      }

      if (!targetId) return;
      const toIndex = currentPages.findIndex((p) => p.id === targetId);
      if (toIndex < 0 || toIndex === fromIndex) return;

      session.lastSwapAt = now;
      onChange(reorderOrganizePages(currentPages, fromIndex, toIndex));
    },
    [onChange],
  );

  const startAutoScroll = useCallback(() => {
    const tick = () => {
      const session = dragRef.current;
      if (!session || !session.active) {
        rafRef.current = null;
        return;
      }
      const viewportH = window.innerHeight;
      let dy = 0;
      if (session.pointerY < AUTOSCROLL_EDGE_PX) {
        const ratio = (AUTOSCROLL_EDGE_PX - Math.max(0, session.pointerY)) / AUTOSCROLL_EDGE_PX;
        dy = -Math.ceil(ratio * AUTOSCROLL_MAX_SPEED);
      } else if (session.pointerY > viewportH - AUTOSCROLL_EDGE_PX) {
        const ratio = (Math.min(viewportH, session.pointerY) - (viewportH - AUTOSCROLL_EDGE_PX)) / AUTOSCROLL_EDGE_PX;
        dy = Math.ceil(ratio * AUTOSCROLL_MAX_SPEED);
      }
      if (dy !== 0) {
        window.scrollBy(0, dy);
        performHitTestSwap(session.pointerX, session.pointerY);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [performHitTestSwap]);

  const activateDrag = useCallback(
    (session: DragSession) => {
      if (session.active) return;
      session.active = true;
      session.lastSwapAt = 0;
      setOverlaySize({ width: session.width, height: session.height });
      setDraggingId(session.id);
      startAutoScroll();
    },
    [startAutoScroll],
  );

  // Sync overlay position as soon as the portal mounts
  useEffect(() => {
    const session = dragRef.current;
    if (draggingId && session && session.active) {
      updateOverlayPosition(session);
    }
  }, [draggingId, updateOverlayPosition]);

  // Global listeners active only while a drag session exists
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      session.pointerX = e.clientX;
      session.pointerY = e.clientY;

      if (!session.active) {
        const dist = Math.hypot(e.clientX - session.startX, e.clientY - session.startY);
        if (session.pointerType === 'touch') {
          if (dist >= TOUCH_CANCEL_MOVE_PX) {
            if (session.holdTimer) {
              clearTimeout(session.holdTimer);
              session.holdTimer = null;
            }
            dragRef.current = null;
          }
          return;
        }
        if (dist >= MOUSE_DRAG_THRESHOLD_PX) {
          activateDrag(session);
        } else {
          return;
        }
      }

      updateOverlayPosition(session);
      performHitTestSwap(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (dragRef.current?.active) {
        e.preventDefault();
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session || e.pointerId !== session.pointerId) return;
      endDrag(false);
    };

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current?.active) {
        e.preventDefault();
        endDrag(true);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
      stopAutoScroll();
      if (dragRef.current?.holdTimer) {
        clearTimeout(dragRef.current.holdTimer);
      }
    };
  }, [activateDrag, endDrag, performHitTestSwap, stopAutoScroll, updateOverlayPosition]);

  const handleTilePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    pageItem: OrganizePageItem,
    idx: number,
  ) => {
    if (busy || loading) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const session: DragSession = {
      id: pageItem.id,
      initialOrder: [...pagesRef.current],
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      pointerX: e.clientX,
      pointerY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      active: false,
      lastSwapAt: 0,
      holdTimer: null,
      startIndex: idx,
      reducedMotion,
    };

    if (e.pointerType === 'touch') {
      session.holdTimer = setTimeout(() => {
        if (dragRef.current === session) {
          activateDrag(session);
        }
      }, TOUCH_HOLD_MS);
    }

    dragRef.current = session;
  };

  const handleTileKeyDown = (
    e: KeyboardEvent<HTMLDivElement>,
    pageItem: OrganizePageItem,
    idx: number,
  ) => {
    if (busy || loading) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      setPreviewPageId(pageItem.id);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (idx > 0) {
        e.preventDefault();
        onChange(reorderOrganizePages(pages, idx, idx - 1));
        setAnnouncement(
          isId
            ? `Halaman ${pageItem.pageNumber} dipindahkan ke posisi ${idx}.`
            : `Moved page ${pageItem.pageNumber} to position ${idx}.`,
        );
      }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      if (idx < pages.length - 1) {
        e.preventDefault();
        onChange(reorderOrganizePages(pages, idx, idx + 1));
        setAnnouncement(
          isId
            ? `Halaman ${pageItem.pageNumber} dipindahkan ke posisi ${idx + 2}.`
            : `Moved page ${pageItem.pageNumber} to position ${idx + 2}.`,
        );
      }
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      handleRotateOne(pageItem.id);
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && pages.length > 1) {
      e.preventDefault();
      handleRemoveOne(pageItem.id);
    }
  };

  const handleRotateOne = (id: string) => {
    onChange(pages.map((item) => (item.id === id ? rotatePageItem(item) : item)));
  };

  const handleRemoveOne = (id: string) => {
    if (pages.length <= 1) return;
    const removeIdx = pages.findIndex((item) => item.id === id);
    const next = pages.filter((item) => item.id !== id);
    onChange(next);
    if (previewPageId === id) {
      const nextPreview = next[Math.min(Math.max(removeIdx, 0), next.length - 1)] ?? null;
      setPreviewPageId(nextPreview?.id ?? null);
    }
  };

  const handleRotateAll = () => {
    onChange(pages.map((item) => rotatePageItem(item)));
  };

  const renderTileContent = (pageItem: OrganizePageItem, idx: number, isOverlay = false) => {
    const isMoved = pageItem.pageNumber !== idx + 1;
    return (
      <>
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex items-center rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary">
              #{idx + 1}
            </span>
            {isMoved ? (
              <span className="truncate font-mono text-[10px] text-secondary">
                p.{pageItem.pageNumber}
              </span>
            ) : null}
            {pageItem.rotationDelta !== 0 ? (
              <span className="font-mono text-[10px] font-semibold text-status-warn">
                {pageItem.rotationDelta}°
              </span>
            ) : null}
          </div>
          <DotsSixVertical
            weight="bold"
            className="size-4 shrink-0 text-secondary/70 transition-colors group-hover:text-primary"
            aria-hidden="true"
          />
        </div>

        <div className="flex h-36 w-full items-center justify-center overflow-hidden sm:h-44">
          <m.img
            src={pageItem.dataUrl}
            alt={isId ? `Halaman ${pageItem.pageNumber}` : `Page ${pageItem.pageNumber}`}
            draggable={false}
            initial={false}
            animate={{ rotate: pageItem.visualRotation }}
            transition={{ type: 'spring', stiffness: 320, damping: 24, mass: 0.75 }}
            className="pointer-events-none max-h-[124px] max-w-full select-none rounded-sm border border-black/15 bg-white object-contain shadow-sm sm:max-h-[144px] sm:max-w-[144px]"
          />
        </div>

        <div className="mt-2 flex items-center justify-between gap-1 sm:mt-2.5 sm:gap-1.5">
          <button
            type="button"
            tabIndex={isOverlay ? -1 : 0}
            aria-label={
              isId
                ? `Perbesar halaman ${pageItem.pageNumber}`
                : `Preview page ${pageItem.pageNumber}`
            }
            onClick={() => setPreviewPageId(pageItem.id)}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-secondary transition-colors hover:border-ink hover:text-primary focus-visible:outline-2 focus-visible:outline-focus sm:size-8"
          >
            <MagnifyingGlassPlus weight="bold" className="size-3.5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={isOverlay ? -1 : 0}
              aria-label={
                isId
                  ? `Putar halaman ${pageItem.pageNumber} 90 derajat`
                  : `Rotate page ${pageItem.pageNumber} 90 degrees`
              }
              onClick={() => handleRotateOne(pageItem.id)}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-secondary transition-colors hover:border-ink hover:text-primary focus-visible:outline-2 focus-visible:outline-focus sm:size-8"
            >
              <ArrowClockwise weight="bold" className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              tabIndex={isOverlay ? -1 : 0}
              disabled={pages.length <= 1}
              aria-label={
                isId ? `Hapus halaman ${pageItem.pageNumber}` : `Remove page ${pageItem.pageNumber}`
              }
              onClick={() => handleRemoveOne(pageItem.id)}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-secondary transition-colors hover:border-ink hover:bg-cat-pdf hover:text-status-error focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-30 sm:size-8"
            >
              <Trash weight="duotone" className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="min-w-0 space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div className="flex flex-col gap-3 rounded-xl border-[1.5px] border-ink bg-surface/95 p-3.5 backdrop-blur-sm sm:p-4 lg:sticky lg:top-16 lg:z-20 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto lg:flex-1">
          <Badge tone="neutral">PDF</Badge>
          <span
            title={file.name}
            className="min-w-0 flex-1 truncate text-sm font-semibold text-primary"
          >
            {file.name}
          </span>
          <span className="shrink-0 font-mono text-xs text-secondary">{formatBytes(file.size)}</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) onReplaceFile(picked);
              e.target.value = '';
            }}
          />
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center lg:shrink-0">
          {pages.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={handleRotateAll}
              disabled={busy || loading}
            >
              <ArrowClockwise weight="bold" className="size-3.5" aria-hidden="true" />
              {isId ? 'Putar Semua' : 'Rotate All'}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
          >
            <UploadSimple weight="bold" className="size-3.5" aria-hidden="true" />
            {isId ? 'Ganti PDF' : 'Change PDF'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="w-full border border-border-subtle sm:w-auto sm:border-transparent"
            onClick={() => onChange(initialPages)}
            disabled={!modified || busy || loading}
          >
            <ArrowCounterClockwise weight="bold" className="size-3.5" aria-hidden="true" />
            {isId ? 'Reset' : 'Reset'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="w-full border border-border-subtle sm:w-auto sm:border-transparent"
            onClick={onClear}
            disabled={busy}
          >
            {isId ? 'Bersihkan' : 'Clear'}
          </Button>
          <span className="hidden lg:inline-flex">
            <Button
              variant="primary"
              size="md"
              disabled={busy || loading || pages.length === 0}
              onClick={onRun}
            >
              {busy ? (
                <>
                  <CircleNotch weight="bold" className="size-4 animate-spin" aria-hidden="true" />
                  <span>{progressLabel}</span>
                </>
              ) : (
                <>
                  <Play weight="fill" className="size-4" aria-hidden="true" />
                  <span>{isId ? 'Proses Sekarang (Lokal)' : 'Process Locally'}</span>
                </>
              )}
            </Button>
          </span>
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-0.5 text-xs text-secondary">
          <span className="font-mono font-medium text-primary">
            {pages.length === initialPages.length
              ? isId
                ? `${pages.length} halaman`
                : `${pages.length} pages`
              : isId
                ? `${pages.length} dari ${initialPages.length} halaman`
                : `${pages.length} of ${initialPages.length} pages`}
          </span>
          <span className="sm:hidden">
            {isId
              ? 'Tahan & geser untuk urutkan · Ketuk zoom untuk perbesar'
              : 'Hold & drag to reorder · Tap zoom to inspect'}
          </span>
          <span className="hidden sm:inline">
            {isId
              ? 'Klik tahan & geser untuk urutkan · Klik kaca pembesar atau klik 2× untuk perbesar'
              : 'Drag & hold to reorder · Click zoom or double-click to inspect'}
          </span>
        </div>

        <span className="sr-only" aria-live="polite">
          {announcement}
        </span>

        {loading && pages.length === 0 ? (
          <div
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5"
            aria-label={isId ? 'Memuat pratinjau halaman…' : 'Loading page thumbnails…'}
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-border-subtle/80 bg-surface/65 p-2 sm:p-2.5"
                aria-hidden="true"
              >
                <div className="h-5 w-10 animate-pulse rounded bg-subtle" />
                <div className="h-36 w-full animate-pulse rounded-lg bg-subtle sm:h-44" />
                <div className="flex justify-end gap-1.5">
                  <div className="size-8 animate-pulse rounded-lg bg-subtle" />
                  <div className="size-8 animate-pulse rounded-lg bg-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            role="list"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5"
          >
            {pages.map((pageItem, idx) => {
              const isDragging = draggingId === pageItem.id;
              return (
                <m.div
                  key={pageItem.id}
                  ref={(el) => {
                    if (el) itemRefs.current.set(pageItem.id, el);
                    else itemRefs.current.delete(pageItem.id);
                  }}
                  layout="position"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  role="listitem"
                  tabIndex={0}
                  aria-roledescription="draggable page"
                  aria-label={
                    isId
                      ? `Halaman ${pageItem.pageNumber}, posisi ${idx + 1} dari ${pages.length}`
                      : `Page ${pageItem.pageNumber}, position ${idx + 1} of ${pages.length}`
                  }
                  onPointerDown={(e) => handleTilePointerDown(e, pageItem, idx)}
                  onDoubleClick={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    setPreviewPageId(pageItem.id);
                  }}
                  onKeyDown={(e) => handleTileKeyDown(e, pageItem, idx)}
                  className={`group relative flex min-w-0 cursor-grab select-none flex-col overflow-hidden rounded-xl border p-2 transition-colors [-webkit-touch-callout:none] active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:p-2.5 ${
                    isDragging
                      ? 'border-dashed border-ink bg-subtle/30 opacity-35'
                      : 'border-border-subtle/80 bg-surface/65 hover:border-ink hover:bg-surface'
                  }`}
                >
                  {renderTileContent(pageItem, idx)}
                </m.div>
              );
            })}
          </div>
        )}
      </div>

      {pages.length > 0 || busy ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-[1.5px] border-ink bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden">
          <div className="mx-auto flex max-w-[1120px] items-center gap-3">
            <span className="shrink-0 font-mono text-xs font-semibold text-secondary">
              {pages.length} {isId ? 'hal.' : 'pg'}
            </span>
            <Button
              variant="primary"
              size="md"
              className="min-h-11 flex-1"
              disabled={busy || loading || pages.length === 0}
              onClick={onRun}
            >
              {busy ? (
                <>
                  <CircleNotch weight="bold" className="size-4 animate-spin" aria-hidden="true" />
                  <span>{progressLabel}</span>
                </>
              ) : (
                <>
                  <Play weight="fill" className="size-4" aria-hidden="true" />
                  <span>{isId ? 'Proses Sekarang (Lokal)' : 'Process Locally'}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      ) : null}

      {draggingId && draggedItem && overlaySize && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={overlayRef}
              style={{
                width: overlaySize.width,
                height: overlaySize.height,
                willChange: 'transform',
              }}
              className="pointer-events-none fixed top-0 left-0 z-50 flex select-none flex-col rounded-xl border-2 border-ink bg-surface p-2.5 shadow-2xl"
              aria-hidden="true"
            >
              {renderTileContent(
                draggedItem,
                pages.findIndex((p) => p.id === draggedItem.id),
                true,
              )}
            </div>,
            document.body,
          )
        : null}

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {previewPage && previewFit ? (
                <m.div
                  key="pdf-organize-lightbox"
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    isId
                      ? `Pratinjau halaman ${previewPage.pageNumber}, posisi ${previewIndex + 1} dari ${pages.length}`
                      : `Preview page ${previewPage.pageNumber}, position ${previewIndex + 1} of ${pages.length}`
                  }
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => {
                    if (Date.now() - gestureRef.current.lastGestureAt < 350) return;
                    setPreviewPageId(null);
                  }}
                  className="fixed inset-0 z-50 flex h-dvh flex-col bg-black/92 backdrop-blur-sm"
                >
                  <div className="flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-6 sm:pt-4">
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex min-w-0 items-center gap-2 rounded-full border border-white/15 bg-[#1E1E1C]/92 px-3.5 py-2 font-mono text-xs text-[#F5F3EE]"
                    >
                      <span className="shrink-0 font-bold">
                        #{previewIndex + 1} / {pages.length}
                      </span>
                      {previewPage.pageNumber !== previewIndex + 1 ? (
                        <span className="shrink-0 text-[#A8A59E]">p.{previewPage.pageNumber}</span>
                      ) : null}
                      {previewPage.rotationDelta !== 0 ? (
                        <span className="shrink-0 font-semibold text-[#FBBF24]">
                          {previewPage.rotationDelta}°
                        </span>
                      ) : null}
                      {previewLoading ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[#A8A59E]">
                          <CircleNotch weight="bold" className="size-3.5 animate-spin" aria-hidden="true" />
                          <span className="hidden sm:inline">{isId ? 'Mempertajam…' : 'Rendering…'}</span>
                        </span>
                      ) : null}
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex shrink-0 items-center gap-2"
                    >
                      <button
                        type="button"
                        aria-label={isId ? 'Putar 90 derajat' : 'Rotate 90 degrees'}
                        onClick={() => handleRotateOne(previewPage.id)}
                        className="inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-white/40 hover:bg-[#282724] focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        <ArrowClockwise weight="bold" className="size-4.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={pages.length <= 1}
                        aria-label={
                          isId
                            ? `Hapus halaman ${previewPage.pageNumber}`
                            : `Remove page ${previewPage.pageNumber}`
                        }
                        onClick={() => handleRemoveOne(previewPage.id)}
                        className="inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-[#F87171]/60 hover:bg-[#3B1D24] hover:text-[#F87171] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-35"
                      >
                        <Trash weight="duotone" className="size-4.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        autoFocus
                        aria-label={isId ? 'Tutup pratinjau' : 'Close preview'}
                        onClick={() => {
                    if (Date.now() - gestureRef.current.lastGestureAt < 350) return;
                    setPreviewPageId(null);
                  }}
                        className="inline-flex size-11 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-white/40 hover:bg-[#282724] focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        <X weight="bold" className="size-4.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="relative flex min-h-0 flex-1 items-center justify-center">
                    <button
                      type="button"
                      disabled={previewIndex <= 0}
                      aria-label={isId ? 'Halaman sebelumnya' : 'Previous page'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (previewIndex > 0) setPreviewPageId(pages[previewIndex - 1]!.id);
                      }}
                      className="absolute left-4 z-10 hidden size-11 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-white/40 hover:bg-[#282724] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-25 sm:inline-flex"
                    >
                      <CaretLeft weight="bold" className="size-5" aria-hidden="true" />
                    </button>

                    <div
                      ref={stageRef}
                      className="flex h-full w-full overflow-auto overscroll-contain px-2 py-1 sm:px-16 sm:py-2"
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: Math.round(previewFit.visualWidth * previewZoom),
                          height: Math.round(previewFit.visualHeight * previewZoom),
                        }}
                        className="relative m-auto flex shrink-0 items-center justify-center"
                      >
                        <m.img
                          key={previewPage.id}
                          src={previewSrc ?? previewPage.dataUrl}
                          alt={
                            isId
                              ? `Pratinjau halaman ${previewPage.pageNumber}`
                              : `Preview of page ${previewPage.pageNumber}`
                          }
                          style={{
                            width: Math.round(previewFit.imgWidth * previewZoom),
                            height: Math.round(previewFit.imgHeight * previewZoom),
                          }}
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (Date.now() - gestureRef.current.lastTouchDoubleTapAt < 450) return;
                            handleToggleDoubleTapZoom(e.clientX, e.clientY);
                          }}
                          initial={{ opacity: 0, scale: 0.97, rotate: previewPage.visualRotation }}
                          animate={{
                            opacity: previewLoading && !previewSrc ? 0.85 : 1,
                            scale: 1,
                            rotate: previewPage.visualRotation,
                          }}
                          transition={{
                            rotate: { type: 'spring', stiffness: 280, damping: 24, mass: 0.8 },
                            opacity: { duration: 0.15 },
                            scale: { duration: 0.18 },
                          }}
                          className={`max-w-none shrink-0 select-none rounded-sm bg-white shadow-2xl ${
                            previewZoom > 1.05 ? 'cursor-zoom-out' : 'cursor-zoom-in'
                          }`}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={previewIndex >= pages.length - 1}
                      aria-label={isId ? 'Halaman berikutnya' : 'Next page'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (previewIndex < pages.length - 1) setPreviewPageId(pages[previewIndex + 1]!.id);
                      }}
                      className="absolute right-4 z-10 hidden size-11 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-white/40 hover:bg-[#282724] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-25 sm:inline-flex"
                    >
                      <CaretRight weight="bold" className="size-5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:justify-center sm:gap-3 sm:px-6 sm:pb-4">
                    <button
                      type="button"
                      disabled={previewIndex <= 0}
                      aria-label={isId ? 'Halaman sebelumnya' : 'Previous page'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (previewIndex > 0) setPreviewPageId(pages[previewIndex - 1]!.id);
                      }}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-white/40 hover:bg-[#282724] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-30 sm:hidden"
                    >
                      <CaretLeft weight="bold" className="size-5" aria-hidden="true" />
                    </button>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-[#1E1E1C]/92 p-1"
                    >
                      <button
                        type="button"
                        disabled={previewZoom <= PREVIEW_ZOOM_MIN}
                        aria-label={isId ? 'Perkecil' : 'Zoom out'}
                        onClick={() => applyZoomAtPoint(previewZoomRef.current - PREVIEW_ZOOM_STEP)}
                        className="inline-flex size-9 items-center justify-center rounded-full text-[#F5F3EE] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-30"
                      >
                        <Minus weight="bold" className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={isId ? 'Reset perbesaran' : 'Reset zoom'}
                        onClick={() => applyZoomAtPoint(1)}
                        className="inline-flex min-h-9 min-w-14 items-center justify-center rounded-full px-2 font-mono text-xs font-semibold tabular-nums text-[#F5F3EE] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        {Math.round(previewZoom * 100)}%
                      </button>
                      <button
                        type="button"
                        disabled={previewZoom >= PREVIEW_ZOOM_MAX}
                        aria-label={isId ? 'Perbesar' : 'Zoom in'}
                        onClick={() => applyZoomAtPoint(previewZoomRef.current + PREVIEW_ZOOM_STEP)}
                        className="inline-flex size-9 items-center justify-center rounded-full text-[#F5F3EE] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-30"
                      >
                        <Plus weight="bold" className="size-4" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={previewIndex >= pages.length - 1}
                      aria-label={isId ? 'Halaman berikutnya' : 'Next page'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (previewIndex < pages.length - 1) setPreviewPageId(pages[previewIndex + 1]!.id);
                      }}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1E1E1C]/92 text-[#F5F3EE] transition-colors hover:border-white/40 hover:bg-[#282724] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-30 sm:hidden"
                    >
                      <CaretRight weight="bold" className="size-5" aria-hidden="true" />
                    </button>

                    <span className="hidden rounded-full border border-white/10 bg-[#1E1E1C]/75 px-3.5 py-1.5 font-mono text-[11px] text-[#A8A59E] sm:inline-flex">
                      {isId
                        ? '← → navigasi · R putar · +/− zoom · Esc tutup'
                        : '← → navigate · R rotate · +/− zoom · Esc close'}
                    </span>
                  </div>
                </m.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
