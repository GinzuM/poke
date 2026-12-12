'use client';

import React, { useState } from 'react';
import { Coins, Check, ShoppingBag } from 'lucide-react';
import { CatalogItem, ItemCategory } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface ShopPanelProps {
  coins: number;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  onPurchased: (itemId: string, remainingCoins: number) => void;
}

const CAT_LABELS: { id: 'all' | ItemCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'hair', label: 'Cabelos' },
  { id: 'outfit', label: 'Roupas' },
  { id: 'accessory', label: 'Acessórios' },
  { id: 'mood', label: 'Humores' },
  { id: 'poke', label: 'Pokes (2P)' },
  { id: 'emote', label: 'Emotes' },
];

export function ShopPanel({ coins, catalog, ownedIds, onPurchased }: ShopPanelProps) {
  const [filter, setFilter] = useState<'all' | ItemCategory>('all');
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibleItems = catalog.filter(
    (item) => !item.is_default && (filter === 'all' || item.category === filter)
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
      setError(err.message || 'Erro ao comprar item.');
    } finally {
      setBuyingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-panel border border-brand-border rounded-xl p-3">
        <div>
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-brand-accent" />
            Loja de Cosméticos, Pokes e Emotes
          </h3>
          <p className="text-xs text-zinc-400">
            Desbloqueio único. Enviar Pokes e Emotes para amigos no lobby é sempre grátis.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded-lg bg-amber-950/60 border border-amber-500/40 text-amber-300 font-bold text-sm flex items-center gap-1.5">
          <Coins className="w-4 h-4" />
          {coins}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CAT_LABELS.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              filter === c.id
                ? 'bg-brand-accent text-white'
                : 'bg-brand-panel border border-brand-border text-zinc-400 hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-700 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleItems.map((item) => {
          const owned = ownedIds.has(item.id);
          const canAfford = coins >= item.price_coins;
          return (
            <div
              key={item.id}
              className="bg-brand-panel border border-brand-border rounded-xl p-3.5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{item.name}</span>
                  <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                    {item.category}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">{item.description}</p>
              </div>

              {owned ? (
                <div className="py-1.5 rounded-lg bg-emerald-950/50 border border-emerald-700/40 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Desbloqueado
                </div>
              ) : (
                <button
                  onClick={() => handleBuy(item)}
                  disabled={!canAfford || buyingId === item.id}
                  className="py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Coins className="w-3.5 h-3.5" />
                  {buyingId === item.id ? 'Comprando...' : `Comprar (${item.price_coins})`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
