'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface CategoryTab<T extends string> {
  id: T;
  label: string;
  icon: string;
}

interface CategoryTabBarProps<T extends string> {
  tabs: CategoryTab<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Classe da aba ativa (loja ambar, editor violeta). */
  activeClassName: string;
  ariaLabel: string;
}

/**
 * Barra de categorias horizontal que da para rolar de verdade:
 * - barra de rolagem visivel e grossa embaixo das abas (nada de esconder);
 * - setinhas nas pontas quando ha mais categoria para aquele lado,
 *   com fade indicando que continua;
 * - arrastar com o mouse no PC (drag-to-scroll) e swipe no celular;
 * - a aba ativa entra na vista ao abrir/trocar de categoria.
 */
export function CategoryTabBar<T extends string>({
  tabs,
  value,
  onChange,
  activeClassName,
  ariaLabel,
}: CategoryTabBarProps<T>) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef(new Map<T, HTMLButtonElement>());
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const dragRef = useRef<{ startX: number; startScroll: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  const updateArrows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateArrows();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateArrows);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateArrows, tabs.length]);

  // Aba ativa sempre visivel (ex.: loja aberta direto numa categoria).
  useEffect(() => {
    const btn = tabRefs.current.get(value);
    btn?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    const t = setTimeout(updateArrows, 350);
    return () => clearTimeout(t);
  }, [value, updateArrows]);

  const scrollByPage = (dir: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(180, el.clientWidth * 0.7), behavior: 'smooth' });
  };

  // Arrastar com o mouse para rolar (no celular o swipe nativo ja funciona).
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = scrollRef.current;
    if (!el) return;
    dragRef.current = { startX: e.clientX, startScroll: el.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = scrollRef.current;
    if (!drag || !el) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 5) drag.moved = true;
    if (drag.moved) el.scrollLeft = drag.startScroll - dx;
  };
  const endDrag = () => {
    if (dragRef.current?.moved) {
      // O clique que vem depois do arrastar nao pode trocar de categoria.
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 50);
    }
    dragRef.current = null;
  };

  const arrowClass =
    'bp-tab-arrow absolute top-[26px] z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-zinc-900/90 text-white shadow-lg shadow-black/50 transition hover:bg-zinc-800 active:scale-95';

  return (
    <div className="relative shrink-0" role="tablist" aria-label={ariaLabel}>
      <div
        ref={scrollRef}
        onScroll={updateArrows}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className="bp-tabbar-scroll flex cursor-grab touch-pan-x gap-2 overflow-x-auto overscroll-x-contain px-3 pb-2.5 pt-3 active:cursor-grabbing [scrollbar-width:auto] [scrollbar-color:rgba(167,139,250,0.8)_rgba(255,255,255,0.07)] [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-violet-400/80 [&::-webkit-scrollbar-thumb:hover]:bg-violet-300"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              if (el) tabRefs.current.set(t.id, el);
              else tabRefs.current.delete(t.id);
            }}
            type="button"
            role="tab"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={`bp-tab flex min-h-[46px] shrink-0 select-none items-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${
              value === t.id
                ? activeClassName
                : 'bg-white/5 text-zinc-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span aria-hidden className="text-base">
              {t.icon}
            </span>{' '}
            {t.label}
          </button>
        ))}
      </div>

      {canLeft && (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-zinc-950/80 to-transparent"
          />
          <button
            type="button"
            aria-label="Categorias anteriores"
            onClick={() => scrollByPage(-1)}
            className={`${arrowClass} left-1`}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </>
      )}
      {canRight && (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-zinc-950/80 to-transparent"
          />
          <button
            type="button"
            aria-label="Mais categorias"
            onClick={() => scrollByPage(1)}
            className={`${arrowClass} right-1`}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}
