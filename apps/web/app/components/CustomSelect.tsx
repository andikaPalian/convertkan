// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { CaretDown, Check } from '@phosphor-icons/react';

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
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      options.findIndex((opt) => opt.value === value),
    ),
  );
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const idx = options.findIndex((opt) => opt.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
  }, [open, options, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectOption = (opt: CustomSelectOption<T>) => {
    onChange(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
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
        onClick={() => setOpen((prev) => !prev)}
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
        {open ? (
          <m.ul
            key="listbox"
            id={listboxId}
            role="listbox"
            aria-labelledby={label ? buttonId : undefined}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-64 origin-top overflow-auto rounded-xl border-[1.5px] border-ink bg-surface p-1.5 shadow-frame"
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
    </div>
  );
}
