'use client';

import React from 'react';
import { Check, Coins, Eye, Lock } from 'lucide-react';
import { CatalogItem } from '@/types/database';

interface PieceColorPaletteProps {
  /** Ex.: "Cor da peça — Suéter Tricô" ou "Cor do cabelo". */
  title: string;
  colors: CatalogItem[];
  selectedId: string;
  ownedIds: Set<string>;
  coins: number;
  buyingId: string | null;
  hexOf: (item: CatalogItem) => string;
  onPick: (item: CatalogItem) => void;
  onBuy: (item: CatalogItem) => void;
}

/**
 * Paleta de cores inline de UMA peca (blusa, calca, tenis ou cabelo).
 * Tocar numa cor troca so aquela peca, com preview imediato. Cor bloqueada
 * mostra preco/cadeado, entra no provador e pode ser desbloqueada aqui mesmo;
 * depois de desbloqueada, vale para qualquer peca.
 */
export function PieceColorPalette({
  title,
  colors,
  selectedId,
  ownedIds,
  coins,
  buyingId,
  hexOf,
  onPick,
  onBuy,
}: PieceColorPaletteProps) {
  if (colors.length === 0) return null;
  const selected = colors.find((c) => c.id === selectedId);
  const selectedLocked = !!selected && !selected.is_default && !ownedIds.has(selected.id);
  const affordable = !!selected && coins >= selected.price_coins;

  return (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/25 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-[10px] font-black uppercase tracking-wider text-zinc-300">
          🎨 {title}
        </div>
        {selected && (
          <div className="shrink-0 text-[10px] font-black text-zinc-400">
            {selected.id === 'dye_original' ? 'Original' : selected.name}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {colors.map((col) => {
          const unlocked = col.is_default || ownedIds.has(col.id);
          const isSelected = selectedId === col.id;
          return (
            <button
              key={col.id}
              type="button"
              title={
                unlocked
                  ? col.name
                  : `${col.name} — testar e desbloquear por ${col.price_coins} moedas`
              }
              onClick={() => onPick(col)}
              className="flex w-11 flex-col items-center gap-0.5"
            >
              <span
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                  isSelected
                    ? 'scale-110 border-white ring-2 ring-violet-400'
                    : unlocked
                    ? 'border-white/30 hover:scale-105'
                    : 'border-white/15 opacity-70 hover:opacity-100'
                }`}
                style={
                  col.id === 'dye_original'
                    ? { background: 'linear-gradient(135deg,#f8fafc 50%,#2b2135 50%)' }
                    : { backgroundColor: hexOf(col) }
                }
              >
                {!unlocked && <Lock className="h-3.5 w-3.5 text-white drop-shadow" />}
                {isSelected && unlocked && <Check className="h-4 w-4 text-white drop-shadow" />}
                {isSelected && !unlocked && <Eye className="h-4 w-4 text-white drop-shadow" />}
              </span>
              <span
                className={`text-[9px] font-bold leading-none ${
                  unlocked ? 'text-zinc-400' : 'text-amber-400'
                }`}
              >
                {unlocked ? (col.id === 'dye_original' ? 'Original' : col.name) : `🪙 ${col.price_coins}`}
              </span>
            </button>
          );
        })}
      </div>

      {selectedLocked && selected && (
        <button
          type="button"
          disabled={!affordable || buyingId === selected.id}
          onClick={() => onBuy(selected)}
          className="arcade-btn-gold flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-black uppercase tracking-wide disabled:opacity-40"
        >
          <Coins className="h-3.5 w-3.5" />
          {buyingId === selected.id
            ? 'Desbloqueando...'
            : affordable
            ? `Desbloquear cor ${selected.name} por ${selected.price_coins} moedas`
            : `Faltam ${selected.price_coins - coins} moedas para a cor ${selected.name}`}
        </button>
      )}
    </div>
  );
}
