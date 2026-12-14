'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSectionProps {
  /** Título da seção (pode incluir ícone). Tocar nele recolhe/expande. */
  title: React.ReactNode;
  /** Contagem de itens, continua visível mesmo recolhida. */
  count: number;
  defaultOpen?: boolean;
  /** Título menor, para subseções (ex.: temas dentro de uma categoria). */
  small?: boolean;
  children: React.ReactNode;
}

/**
 * Seção de lista recolhível: o cabeçalho é um botão com setinha que
 * esconde/mostra os itens. Estado local da sessão, padrão aberto.
 */
export function CollapsibleSection({
  title,
  count,
  defaultOpen = true,
  small = false,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-lg py-1 text-left transition active:scale-[0.99]"
      >
        <span
          className={`font-black uppercase tracking-wider text-zinc-200 ${
            small ? 'text-[10px] text-zinc-300' : 'text-[11px]'
          }`}
        >
          {title}
        </span>
        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-black text-zinc-300">
          {count}
        </span>
        <span className="h-px flex-1 bg-white/10" />
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-300 ${
            open ? '' : '-rotate-90'
          }`}
        />
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="min-h-0 overflow-hidden" aria-hidden={!open}>
          {children}
        </div>
      </div>
    </div>
  );
}
