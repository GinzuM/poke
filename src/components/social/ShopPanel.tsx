'use client';

import React, { useState } from 'react';
import { Coins, Check, ShoppingBag, Eye, RotateCcw, X } from 'lucide-react';
import { CatalogItem, ItemCategory } from '@/types/database';
import { CLOTHES_DYE_HEX, HAIR_COLOR_HEX } from '@/lib/catalog';
import { getSupabase } from '@/lib/supabase/client';

interface ShopPanelProps {
  coins: number;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  previewItem: CatalogItem | null;
  onPreviewItem: (item: CatalogItem | null) => void;
  onPurchased: (itemId: string, remainingCoins: number) => void;
  onClose: () => void;
}

const CAT_LABELS: { id: 'all' | ItemCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'top', label: 'Superior' },
  { id: 'bottom', label: 'Inferior' },
  { id: 'shoes', label: 'Sapatos' },
  { id: 'hair', label: 'Cabelo' },
  { id: 'hair_color', label: 'Cor' },
  { id: 'clothes_color', label: 'Tintura' },
  { id: 'accessory', label: 'Acess.' },
  { id: 'poke', label: 'Pokes 2P' },
  { id: 'group_emote', label: 'Grupo 2+' },
  { id: 'emote', label: 'Emotes' },
  { id: 'mood', label: 'Humor' },
];

const CAT_BADGE_NAME: Record<string, string> = {
  top: 'Superior',
  bottom: 'Inferior',
  shoes: 'Sapato',
  hair: 'Cabelo',
  hair_color: 'Cor',
  clothes_color: 'Tintura',
  accessory: 'Acess.',
  poke: 'Poke 2P',
  group_emote: 'Grupo 2+',
  emote: 'Solo',
  mood: 'Humor',
};

export function ShopPanel({
  coins,
  catalog,
  ownedIds,
  previewItem,
  onPreviewItem,
  onPurchased,
  onClose,
}: ShopPanelProps) {
  const [filter, setFilter] = useState<'all' | ItemCategory>('all');
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleItems = catalog.filter(
    (item) =>
      !item.is_default &&
      item.category !== 'outfit' &&
      (filter === 'all' || item.category === filter)
  );

  async function handleBuy(item: CatalogItem) {
    setBuyingId(item.id);
    setError(null);
    try {
      const supabase = getSupabase();
      const { data, error: rpcErr } = await supabase.rpc('buy_item', {
        p_item_id: item.id,
      });
      if (rpcErr) throw rpcErr;
      onPurchased(item.id, data.remaining_coins);
    } catch (err: any) {
      setError(err.message || 'Erro ao comprar.');
    } finally {
      setBuyingId(null);
    }
  }

  return (
    <div className="arcade-glass rounded-2xl flex flex-col h-full overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wide">
          <ShoppingBag className="w-4 h-4 text-amber-400" />
          Loja
        </div>
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 font-black text-xs flex items-center gap-1">
            <Coins className="w-3.5 h-3.5" /> {coins}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-3 pt-2 pb-1 flex gap-1.5 overflow-x-auto thin-scroll shrink-0">
        {CAT_LABELS.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 transition ${
              filter === c.id
                ? 'bg-amber-500 text-zinc-950 font-black'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mx-3 mt-2 p-2 rounded-xl bg-red-950/70 border border-red-500/40 text-[11px] text-red-200 shrink-0">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto thin-scroll p-3">
        <div className="grid grid-cols-2 gap-2">
          {visibleItems.map((item) => {
            const owned = ownedIds.has(item.id);
            const isPreviewing = previewItem?.id === item.id;
            const colorDot =
              item.category === 'hair_color'
                ? HAIR_COLOR_HEX[item.id]
                : item.category === 'clothes_color'
                ? CLOTHES_DYE_HEX[item.id]
                : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onPreviewItem(isPreviewing ? null : item)}
                className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between gap-2 ${
                  isPreviewing
                    ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50'
                    : 'border-white/10 bg-white/5 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-xs truncate flex items-center gap-1.5">
                      {colorDot && (
                        <span
                          className="w-3 h-3 rounded-full border border-white/50 shrink-0"
                          style={{ backgroundColor: colorDot }}
                        />
                      )}
                      <span className="truncate">{item.name}</span>
                    </span>
                    {isPreviewing && (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 shrink-0">
                        Testando
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-zinc-400 line-clamp-2 mt-0.5">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between text-[11px] font-black pt-1 border-t border-white/5">
                  <span className="text-[9px] uppercase text-zinc-500">
                    {CAT_BADGE_NAME[item.category] || item.category}
                  </span>
                  {owned ? (
                    <span className="text-emerald-400 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Seu
                    </span>
                  ) : (
                    <span className="text-amber-300 flex items-center gap-1">
                      <Coins className="w-3 h-3" /> {item.price_coins}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-3 border-t border-white/10 bg-black/25 shrink-0">
        {previewItem ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-black truncate flex items-center gap-1 text-amber-300">
                <Eye className="w-3.5 h-3.5 shrink-0" /> {previewItem.name}
              </div>
              <div className="text-[10px] text-zinc-400">
                {previewItem.category === 'group_emote'
                  ? 'Testando com 3 avatares em grupo'
                  : previewItem.category === 'poke'
                  ? 'Testando ação em dupla no palco'
                  : previewItem.category === 'emote'
                  ? 'Testando animação ao vivo'
                  : 'Testando ao vivo no seu avatar'}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onPreviewItem(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-300"
                title="Limpar provador"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              {ownedIds.has(previewItem.id) ? (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-black">
                  Desbloqueado
                </div>
              ) : (
                <button
                  type="button"
                  disabled={coins < previewItem.price_coins || buyingId === previewItem.id}
                  onClick={() => handleBuy(previewItem)}
                  className="px-3.5 py-2 rounded-xl arcade-btn-gold text-xs font-black disabled:opacity-40 flex items-center gap-1"
                >
                  <Coins className="w-3.5 h-3.5" />
                  {buyingId === previewItem.id ? '...' : `Comprar (${previewItem.price_coins})`}
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-center text-zinc-400">
            Toque em qualquer item acima para testar no 3D antes de comprar.
          </p>
        )}
      </div>
    </div>
  );
}
