'use client';

import React, { useMemo, useState } from 'react';
import { Coins, Check, ShoppingBag, Eye, RotateCcw, X, Search, Lock } from 'lucide-react';
import { CatalogItem, ItemCategory } from '@/types/database';
import {
  CLOTHES_DYE_HEX,
  HAIR_COLOR_HEX,
  PIECE_COLOR_ORDER,
  isPieceColorUnlocked,
  variationItem,
} from '@/lib/catalog';
import { CATEGORY_ICON, CATEGORY_LABEL, itemIcon } from '@/lib/itemIcons';
import { getSupabase } from '@/lib/supabase/client';
import { PieceColorPalette } from '@/components/avatar/PieceColorPalette';

interface ShopPanelProps {
  coins: number;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  previewItem: CatalogItem | null;
  onPreviewItem: (item: CatalogItem | null) => void;
  /** Cor escolhida no provador para a peca em teste (so aquela peca). */
  previewColorId: string | null;
  onPreviewColor: (colorId: string) => void;
  onPurchased: (itemId: string, remainingCoins: number) => void;
  onClose: () => void;
  /** Categoria inicial (ex.: vindo da aba Ações do editor). */
  initialFilter?: 'all' | ItemCategory;
}

type ShopFilter = 'all' | 'actions' | ItemCategory;

// Ordem das secoes na visao "Todos": acoes primeiro (pedido do Ginzu),
// depois visual e humor. Cor nao e categoria da loja: ela aparece inline
// na paleta da peca em teste, no rodape do provador.
const SECTION_ORDER: ItemCategory[] = [
  'emote',
  'poke',
  'group_emote',
  'hair',
  'top',
  'bottom',
  'shoes',
  'accessory',
  'mood',
];

const FILTERS: { id: ShopFilter; label: string; icon: string }[] = [
  { id: 'all', label: 'Todos', icon: '🛍️' },
  { id: 'actions', label: 'Ações', icon: '🎭' },
  { id: 'emote', label: 'Emotes', icon: '🎭' },
  { id: 'poke', label: 'Pokes 2P', icon: '🤝' },
  { id: 'group_emote', label: 'Grupo 2+', icon: '👥' },
  { id: 'hair', label: 'Cabelo', icon: '💇' },
  { id: 'top', label: 'Superior', icon: '👕' },
  { id: 'bottom', label: 'Inferior', icon: '👖' },
  { id: 'shoes', label: 'Sapatos', icon: '👟' },
  { id: 'accessory', label: 'Acess.', icon: '✨' },
  { id: 'mood', label: 'Humor', icon: '😊' },
];

const ACTION_CATEGORIES: ItemCategory[] = ['emote', 'poke', 'group_emote'];

export function ShopPanel({
  coins,
  catalog,
  ownedIds,
  previewItem,
  onPreviewItem,
  previewColorId,
  onPreviewColor,
  onPurchased,
  onClose,
  initialFilter = 'all',
}: ShopPanelProps) {
  const [filter, setFilter] = useState<ShopFilter>(initialFilter);
  const [search, setSearch] = useState('');
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matchesSearch = (item: CatalogItem) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (CATEGORY_LABEL[item.category] || '').toLowerCase().includes(q)
    );
  };

  // Loja vende o que nao e gratis; itens gratis/default aparecem como
  // "Seu" nas secoes de acoes/humor para o jogador saber o que ja tem.
  const sections = useMemo(() => {
    const wanted: ItemCategory[] =
      filter === 'all'
        ? SECTION_ORDER
        : filter === 'actions'
        ? ACTION_CATEGORIES
        : [filter];
    return wanted
      .map((category) => {
        const items = catalog
          .filter(
            (item) =>
              item.category === category &&
              matchesSearch(item) &&
              // Visual gratis nao polui a loja; acoes e humores gratis
              // aparecem marcados como seus.
              (!item.is_default || ACTION_CATEGORIES.includes(category) || category === 'mood')
          )
          .sort((a, b) => {
            const rank = (i: CatalogItem) =>
              ownedIds.has(i.id) || i.is_default ? 1 : 0;
            return rank(a) - rank(b) || a.price_coins - b.price_coins || a.name.localeCompare(b.name);
          });
        return { category, items };
      })
      .filter((s) => s.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, filter, search, ownedIds]);

  const totalVisible = sections.reduce((acc, s) => acc + s.items.length, 0);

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

  const renderCard = (item: CatalogItem) => {
    const owned = item.is_default || ownedIds.has(item.id);
    const isPreviewing = previewItem?.id === item.id;
    const affordable = coins >= item.price_coins;
    const colorDot = null;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onPreviewItem(isPreviewing ? null : item)}
        className={`relative flex min-h-[112px] flex-col items-center gap-1 rounded-2xl border p-2.5 text-center transition active:scale-[0.98] ${
          isPreviewing
            ? 'border-amber-300 bg-gradient-to-b from-amber-500/30 to-amber-900/30 ring-1 ring-amber-300/70'
            : owned
            ? 'border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-400/50'
            : 'border-white/10 bg-white/5 hover:border-amber-400/50 hover:bg-white/10'
        }`}
      >
        {isPreviewing && (
          <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-zinc-950">
            <Eye className="h-3 w-3" /> Testando
          </span>
        )}
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-2xl text-[26px] leading-none ${
            isPreviewing ? 'bg-white/20' : 'bg-white/5'
          }`}
          style={colorDot ? { backgroundColor: colorDot } : undefined}
        >
          {colorDot ? '' : itemIcon(item)}
        </span>
        <span className="w-full truncate text-xs font-black text-white">{item.name}</span>
        <span className="line-clamp-2 w-full text-[10px] leading-tight text-zinc-400">
          {item.description}
        </span>
        <span className="mt-auto pt-0.5">
          {owned ? (
            <span className="flex items-center gap-0.5 text-[10px] font-black uppercase text-emerald-400">
              <Check className="h-3 w-3" /> {item.is_default ? 'Grátis · seu' : 'Seu'}
            </span>
          ) : (
            <span
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black ${
                affordable
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-white/5 text-zinc-500'
              }`}
              title={affordable ? undefined : 'Moedas insuficientes'}
            >
              {!affordable && <Lock className="h-3 w-3" />}
              <Coins className="h-3 w-3" /> {item.price_coins}
            </span>
          )}
        </span>
      </button>
    );
  };

  // Paleta de variacoes da peca em teste: cabelo usa hair_color; roupa e
  // sapato mostram as variacoes daquela peca (posse por peca, precinho).
  // Variacao nao e card da loja: so aparece aqui, na paleta da peca.
  const previewColorCategory: ItemCategory | null =
    previewItem?.category === 'hair'
      ? 'hair_color'
      : previewItem &&
        ['top', 'bottom', 'shoes'].includes(previewItem.category)
      ? 'clothes_color'
      : null;
  const catalogById = useMemo(() => new Map(catalog.map((i) => [i.id, i])), [catalog]);
  const previewColors = previewColorCategory
    ? catalog
        .filter((i) => i.category === previewColorCategory)
        .sort((a, b) =>
          previewColorCategory === 'clothes_color'
            ? PIECE_COLOR_ORDER.indexOf(a.id) - PIECE_COLOR_ORDER.indexOf(b.id)
            : Number(b.is_default || ownedIds.has(b.id)) -
                Number(a.is_default || ownedIds.has(a.id)) ||
              a.price_coins - b.price_coins ||
              a.name.localeCompare(b.name)
        )
    : [];

  return (
    <div className="arcade-glass flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wide">
          <ShoppingBag className="h-4 w-4 text-amber-400" />
          Loja
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-black text-amber-300">
            <Coins className="h-3.5 w-3.5" /> {coins}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg bg-white/5 p-1.5 text-zinc-300 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="thin-scroll flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-1 pt-2">
        {FILTERS.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
              filter === c.id
                ? 'bg-amber-500 font-black text-zinc-950'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <span aria-hidden>{c.icon}</span> {c.label}
          </button>
        ))}
      </div>

      <div className="shrink-0 px-3 pb-1 pt-1.5">
        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar na loja... (ex.: bonk, dança, coroa)"
            className="w-full bg-transparent text-xs font-semibold text-white outline-none placeholder:text-zinc-500"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="text-zinc-400">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      </div>

      {error && (
        <div className="mx-3 mt-2 shrink-0 rounded-xl border border-red-500/40 bg-red-950/70 p-2 text-[11px] text-red-200">
          {error}
        </div>
      )}

      <div className="thin-scroll flex-1 space-y-4 overflow-y-auto p-3">
        {filter === 'all' && !search && (
          <button
            type="button"
            onClick={() => setFilter('actions')}
            className="w-full rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/25 via-fuchsia-500/20 to-violet-600/25 p-3 text-left transition hover:border-amber-300"
          >
            <span className="text-sm font-black text-white">
              🎭 Ações do BuddyPoke
            </span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-300">
              Emotes, pokes em dupla e o Bonk Coletivo para usar no lobby. Toque para ver só as
              ações e testar a animação no palco antes de comprar.
            </span>
          </button>
        )}

        {sections.map((section) => (
          <div key={section.category} className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-200">
                {CATEGORY_ICON[section.category]} {CATEGORY_LABEL[section.category]}
              </span>
              <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-black text-zinc-300">
                {section.items.length}
              </span>
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <div className="grid grid-cols-2 gap-2">{section.items.map(renderCard)}</div>
          </div>
        ))}

        {totalVisible === 0 && (
          <p className="py-8 text-center text-xs font-semibold text-zinc-500">
            Nada encontrado para “{search}”.
          </p>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-white/10 bg-black/25 p-3">
        {previewItem &&
          previewColorCategory &&
          previewColorId &&
          previewItem.id !== 'shoe_barefoot' && (
          <PieceColorPalette
            title={
              previewItem.category === 'hair'
                ? `Cor do cabelo — ${previewItem.name}`
                : `Variações de cor — ${previewItem.name}`
            }
            colors={previewColors}
            selectedId={previewColorId}
            ownedIds={ownedIds}
            coins={coins}
            buyingId={buyingId}
            hexOf={(i) =>
              previewColorCategory === 'hair_color'
                ? HAIR_COLOR_HEX[i.id] || '#2e2733'
                : CLOTHES_DYE_HEX[i.id] || '#e5e7eb'
            }
            onPick={(i) => onPreviewColor(i.id)}
            onBuy={handleBuy}
            purchaseItemFor={
              previewColorCategory === 'clothes_color'
                ? (color) => variationItem(previewItem, color, catalogById)
                : undefined
            }
            isColorUnlocked={
              previewColorCategory === 'clothes_color'
                ? (color) => isPieceColorUnlocked(previewItem.id, color, ownedIds)
                : undefined
            }
            buyNoun={previewColorCategory === 'clothes_color' ? 'variação' : 'cor'}
          />
        )}
        {previewItem ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1 truncate text-xs font-black text-amber-300">
                <Eye className="h-3.5 w-3.5 shrink-0" /> {itemIcon(previewItem)}{' '}
                {previewItem.name}
              </div>
              <div className="text-[10px] text-zinc-400">
                {previewItem.category === 'group_emote'
                  ? 'Testando com 3 avatares em grupo'
                  : previewItem.category === 'poke'
                  ? 'Testando ação em dupla no palco'
                  : previewItem.category === 'emote'
                  ? 'Testando animação ao vivo'
                  : previewItem.category === 'mood'
                  ? 'Testando o humor no seu avatar'
                  : 'Testando ao vivo no seu avatar'}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPreviewItem(null)}
                className="rounded-xl bg-white/10 p-2 text-zinc-300 hover:bg-white/20"
                title="Limpar provador"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              {previewItem.is_default || ownedIds.has(previewItem.id) ? (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-3 py-2 text-xs font-black text-emerald-300">
                  Desbloqueado ✓
                </div>
              ) : (
                <button
                  type="button"
                  disabled={coins < previewItem.price_coins || buyingId === previewItem.id}
                  onClick={() => handleBuy(previewItem)}
                  className="arcade-btn-gold flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-black disabled:opacity-40"
                >
                  <Coins className="h-3.5 w-3.5" />
                  {buyingId === previewItem.id
                    ? '...'
                    : coins < previewItem.price_coins
                    ? `Faltam ${previewItem.price_coins - coins}`
                    : `Comprar (${previewItem.price_coins})`}
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-center text-[11px] text-zinc-400">
            Toque em qualquer item para testar no 3D antes de comprar. 🪙 Saldo: {coins}
          </p>
        )}
      </div>
    </div>
  );
}
