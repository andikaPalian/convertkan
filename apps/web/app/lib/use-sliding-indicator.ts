// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export const SLIDING_PILL_TRANSITION =
  'transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

interface IndicatorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  ready: boolean;
  animated: boolean;
}

const EMPTY_RECT: IndicatorRect = {
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  ready: false,
  animated: false,
};

export interface ComputeCenteredScrollArgs {
  offsetLeft: number;
  itemWidth: number;
  scrollerClientWidth: number;
  scrollerScrollWidth: number;
}

/**
 * Calculates the horizontal scroll offset to center an active tab inside a
 * horizontally scrollable tab strip without triggering vertical page scroll.
 */
export function computeCenteredScrollLeft({
  offsetLeft,
  itemWidth,
  scrollerClientWidth,
  scrollerScrollWidth,
}: ComputeCenteredScrollArgs): number {
  const maxScroll = Math.max(0, scrollerScrollWidth - scrollerClientWidth);
  if (maxScroll === 0) return 0;
  const targetLeft = offsetLeft - (scrollerClientWidth - itemWidth) / 2;
  return Math.max(0, Math.min(targetLeft, maxScroll));
}

export interface UseSlidingIndicatorOptions {
  enabled?: boolean;
  centerActive?: boolean;
}

/**
 * Measures the active tab inside a `position: relative` container and returns
 * a GPU-composited `transform`/`width`/`height` style for a gliding pill.
 * Works with `LazyMotion` `domAnimation` (no `domMax` layout projection needed)
 * and supports both single-row scrolling strips and multi-row wrapped groups.
 */
export function useSlidingIndicator<T extends string>(
  activeKey: T | null,
  { enabled = true, centerActive = true }: UseSlidingIndicatorOptions = {},
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<T, HTMLElement>>(new Map());
  const rafRef = useRef<number | null>(null);
  const [rect, setRect] = useState<IndicatorRect>(EMPTY_RECT);

  const registerItem = useCallback(
    (key: T) => (el: HTMLElement | null) => {
      if (el) {
        itemRefs.current.set(key, el);
      } else {
        itemRefs.current.delete(key);
      }
    },
    [],
  );

  const measure = useCallback(
    (shouldCenter: boolean) => {
      if (!enabled || !activeKey) {
        setRect((prev) => (prev.ready ? EMPTY_RECT : prev));
        return;
      }

      const el = itemRefs.current.get(activeKey);
      if (!el) return;

      const nextLeft = el.offsetLeft;
      const nextTop = el.offsetTop;
      const nextWidth = el.offsetWidth;
      const nextHeight = el.offsetHeight;

      if (nextWidth === 0 || nextHeight === 0) return;

      setRect((prev) => {
        if (
          prev.ready &&
          prev.left === nextLeft &&
          prev.top === nextTop &&
          prev.width === nextWidth &&
          prev.height === nextHeight
        ) {
          return prev;
        }
        return {
          left: nextLeft,
          top: nextTop,
          width: nextWidth,
          height: nextHeight,
          ready: true,
          animated: prev.ready ? true : false,
        };
      });

      if (shouldCenter) {
        const scroller = el.closest<HTMLElement>('[data-tab-scroller]');
        if (scroller && scroller.scrollWidth > scroller.clientWidth) {
          const targetLeft = computeCenteredScrollLeft({
            offsetLeft: el.offsetLeft,
            itemWidth: el.offsetWidth,
            scrollerClientWidth: scroller.clientWidth,
            scrollerScrollWidth: scroller.scrollWidth,
          });
          const reducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          scroller.scrollTo({
            left: targetLeft,
            behavior: reducedMotion ? 'auto' : 'smooth',
          });
        }
      }
    },
    [activeKey, enabled],
  );

  // Measure immediately on activeKey/enabled changes so the pill tracks without lag.
  useIsomorphicLayoutEffect(() => {
    measure(centerActive);
  }, [centerActive, measure]);

  // Enable CSS transitions one frame after the first valid measurement so the pill
  // snaps cleanly on mount/reopen instead of flying in from (0, 0).
  useEffect(() => {
    if (!rect.ready || rect.animated) return;
    rafRef.current = window.requestAnimationFrame(() => {
      setRect((prev) => (prev.ready && !prev.animated ? { ...prev, animated: true } : prev));
      rafRef.current = null;
    });
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [rect.animated, rect.ready]);

  // Re-measure on container resize, window resize, and webfont finish.
  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;

    const handleResize = () => measure(false);
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(handleResize);
      observer.observe(container);
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measure(false);
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [enabled, measure]);

  const pillStyle: CSSProperties = {
    transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  };

  return {
    containerRef,
    registerItem,
    pillStyle,
    ready: rect.ready,
    animated: rect.animated,
  };
}
