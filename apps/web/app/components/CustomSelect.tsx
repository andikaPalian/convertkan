// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { CaretDown, Check, X } from '@phosphor-icons/react';

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
}

export interface CustomSelectProps<T extends string = string> {
  label?: string;
  ariaLabel?: string;
  value: T;
  options: Array<CustomSelectOption<T>>;
  onChange: (value: T) => void;
  compact?: boolean;
  className?: string;
  id?: string;
}

export function CustomSelect<T extends string = string>({
  label,
  ariaLabel,
  value,
  options,
  onChange,
  compact = false,
  className = '',
  id,
}: CustomSelectProps<T>) {
  const autoId = useId();
  const buttonId = id ?? `select-${autoId}`;
  const listboxId = `${buttonId}-listbox`;
  const [open, setOpen] = useState(false);
  const [isMobileSheet, setIsMobileSheet] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      options.findIndex((opt) => opt.value === value),
    ),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const sheetDragRef = useRef<{
    pointerId: number;
    startY: number;
    startTime: number;
    dy: number;
  } | null>(null);
  const sheetSpringTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sheetSpringTimerRef.current !== null) {
        window.clearTimeout(sheetSpringTimerRef.current);
      }
    };
  }, []);

  const handleSheetPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (sheetSpringTimerRef.current !== null) {
      window.clearTimeout(sheetSpringTimerRef.current);
      sheetSpringTimerRef.current = null;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    sheet.style.transition = 'none';
    if (backdropRef.current) {
      backdropRef.current.style.transition = 'none';
    }
    sheetDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: performance.now(),
      dy: 0,
    };
  };

  const handleSheetPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    const sheet = sheetRef.current;
    if (!drag || !sheet || event.pointerId !== drag.pointerId) return;
    const rawDy = event.clientY - drag.startY;
    const dy = rawDy >= 0 ? rawDy : rawDy * 0.16;
    drag.dy = rawDy;
    sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
    if (backdropRef.current) {
      const progress = Math.min(1, Math.max(0, dy / 280));
      backdropRef.current.style.opacity = String(1 - progress * 0.65);
    }
  };

  const handleSheetPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    const sheet = sheetRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    sheetDragRef.current = null;
    if (!sheet) return;

    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = drag.dy / elapsed;
    const shouldClose = drag.dy > 80 || (drag.dy > 24 && velocity > 0.45);

    if (shouldClose) {
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (backdropRef.current) {
        backdropRef.current.style.transition = '';
        backdropRef.current.style.opacity = '';
      }
      setOpen(false);
    } else {
      sheet.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
      sheet.style.transform = 'translate3d(0, 0, 0)';
      if (backdropRef.current) {
        backdropRef.current.style.transition = 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)';
        backdropRef.current.style.opacity = '1';
      }
      sheetSpringTimerRef.current = window.setTimeout(() => {
        if (sheetRef.current) {
          sheetRef.current.style.transition = '';
          sheetRef.current.style.transform = '';
        }
        if (backdropRef.current) {
          backdropRef.current.style.transition = '';
          backdropRef.current.style.opacity = '';
        }
        sheetSpringTimerRef.current = null;
      }, 280);
    }
  };

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  const openDropdown = () => {
    const mobile =
      typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;
    setIsMobileSheet(mobile);
    if (!mobile && rootRef.current && typeof window !== 'undefined') {
      const rect = rootRef.current.getBoundingClientRect();
      setOpenUpward(window.innerHeight - rect.bottom < 260 && rect.top > 260);
    } else {
      setOpenUpward(false);
    }
    const idx = options.findIndex((opt) => opt.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    if (isMobileSheet) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
        document.removeEventListener('keydown', onKeyDown);
      };
    }
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isMobileSheet, open]);

  const selectOption = (opt: CustomSelectOption<T>) => {
    onChange(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openDropdown();
      } else {
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openDropdown();
      } else {
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        openDropdown();
      } else {
        const target = options[activeIndex];
        if (target) selectOption(target);
      }
    } else if (event.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={`relative space-y-1.5 ${className}`.trim()}>
      {label ? (
        <label htmlFor={buttonId} className="block text-xs font-semibold text-secondary">
          {label}
        </label>
      ) : null}

      <m.button
        id={buttonId}
        type="button"
        role="combobox"
        aria-label={label ? undefined : ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.12, ease: EASE_OUT }}
        onClick={() => (open ? setOpen(false) : openDropdown())}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border-[1.5px] border-ink bg-canvas text-left text-primary transition-colors hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
          compact ? 'min-h-9 px-2.5 py-1.5 text-xs font-semibold' : 'min-h-11 px-3.5 py-2 text-sm font-medium'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{selected?.label ?? ''}</span>
          {selected?.badge ? (
            <span className="shrink-0 rounded border border-border-subtle bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-secondary">
              {selected.badge}
            </span>
          ) : null}
        </span>
        <CaretDown
          weight="bold"
          className={`size-3.5 shrink-0 text-secondary transition-transform duration-200 ease-out ${
            open ? 'rotate-180 text-primary' : ''
          }`}
          aria-hidden="true"
        />
      </m.button>

      <AnimatePresence>
        {open && !isMobileSheet ? (
          <m.ul
            key="listbox"
            id={listboxId}
            role="listbox"
            aria-labelledby={label ? buttonId : undefined}
            initial={{ opacity: 0, y: openUpward ? 6 : -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openUpward ? 4 : -4, scale: 0.985 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className={`absolute inset-x-0 z-40 max-h-64 overflow-auto rounded-xl border-[1.5px] border-ink bg-surface p-1.5 shadow-frame ${
              openUpward ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top'
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`flex w-full items-start justify-between gap-2.5 rounded-lg px-3 py-2 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'bg-subtle text-primary'
                        : isActive
                          ? 'bg-subtle/60 text-primary'
                          : 'text-primary hover:bg-subtle/60'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={`${compact ? 'text-xs' : 'text-sm'} font-semibold leading-snug`}>
                          {opt.label}
                        </span>
                        {opt.badge ? (
                          <span className="shrink-0 rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-secondary">
                            {opt.badge}
                          </span>
                        ) : null}
                      </span>
                      {opt.description ? (
                        <span className="mt-0.5 block text-[11px] leading-snug text-secondary">
                          {opt.description}
                        </span>
                      ) : null}
                    </span>
                    {isSelected ? (
                      <Check weight="bold" className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </m.ul>
        ) : null}
      </AnimatePresence>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open && isMobileSheet ? (
                <m.div
                  ref={backdropRef}
                  key="select-sheet-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-[2px]"
                >
                  <m.div
                    ref={sheetRef}
                    initial={{ y: '100%' }}
                    animate={{
                      y: 0,
                      transition: { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 },
                    }}
                    exit={{
                      y: '100%',
                      transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] },
                    }}
                    onClick={(event) => event.stopPropagation()}
                    className="flex max-h-[70dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t-[1.5px] border-ink bg-surface shadow-2xl will-change-transform"
                  >
                    <div
                      onPointerDown={handleSheetPointerDown}
                      onPointerMove={handleSheetPointerMove}
                      onPointerUp={handleSheetPointerEnd}
                      onPointerCancel={handleSheetPointerEnd}
                      className="shrink-0 touch-none select-none px-4 pt-2.5 pb-2"
                    >
                      <div
                        className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-border-subtle"
                        aria-hidden="true"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-sm font-bold text-primary">
                          {label ?? ariaLabel ?? ''}
                        </span>
                        <button
                          type="button"
                          aria-label="Close"
                          onClick={() => setOpen(false)}
                          className="inline-flex size-11 items-center justify-center rounded-full border border-border-subtle bg-canvas text-primary transition-colors hover:border-ink hover:bg-subtle active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          <X weight="bold" className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <ul
                      id={listboxId}
                      role="listbox"
                      aria-labelledby={label ? buttonId : undefined}
                      className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pt-1 pb-[calc(0.85rem+env(safe-area-inset-bottom))]"
                    >
                      {options.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                          <li key={opt.value} role="option" aria-selected={isSelected}>
                            <button
                              type="button"
                              onClick={() => selectOption(opt)}
                              className={`flex min-h-11 w-full items-start justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-[background-color,transform] duration-150 active:scale-[0.985] ${
                                isSelected
                                  ? 'bg-subtle text-primary ring-1 ring-ink/30'
                                  : 'text-primary hover:bg-subtle/60'
                              }`}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span className="text-sm font-semibold leading-snug">
                                    {opt.label}
                                  </span>
                                  {opt.badge ? (
                                    <span className="shrink-0 rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-secondary">
                                      {opt.badge}
                                    </span>
                                  ) : null}
                                </span>
                                {opt.description ? (
                                  <span className="mt-0.5 block text-xs leading-snug text-secondary">
                                    {opt.description}
                                  </span>
                                ) : null}
                              </span>
                              {isSelected ? (
                                <Check
                                  weight="bold"
                                  className="mt-0.5 size-4 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </m.div>
                </m.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
