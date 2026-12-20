'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Check, Save, Sparkles, X, Shuffle, Coins, ShoppingBag, Eye } from 'lucide-react';
import { AvatarConfig, CatalogItem, ItemCategory, NormalizedAvatarConfig } from '@/types/database';
import {
  CLOTHES_DYE_HEX,
  HAIR_COLOR_HEX,
  PIECE_COLOR_ORDER,
  isPieceColorUnlocked,
  normalizeAvatarConfig,
  SKIN_PALETTE,
  variationItem,
} from '@/lib/catalog';
import { itemIcon } from '@/lib/itemIcons';
import { PieceColorPalette } from '@/components/avatar/PieceColorPalette';
import { CategoryTabBar } from '@/components/CategoryTabBar';
import { CollapsibleSection } from '@/components/CollapsibleSection';
import { groupItemsByTheme } from '@/lib/itemThemes';
import { getSupabase } from '@/lib/supabase/client';

interface AvatarEditorProps {
  initialConfig: AvatarConfig;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  coins: number;
  onPurchased: (itemId: string, remainingCoins: number) => void;
  onChangePreview: (draft: NormalizedAvatarConfig) => void;
  onSaved: (newConfig: NormalizedAvatarConfig) => void;
  /** Abre a loja; com categoria, ja abre filtrada nela (ex.: 'emote'). */
  onGoToShop: (category?: ItemCategory) => void;
  onClose: () => void;
}

type EditorTab = 'hair' | 'top' | 'bottom' | 'shoes' | 'accessory' | 'mood' | 'skin' | 'emotes';

const TABS: { id: EditorTab; label: string; icon: string }[] = [
  { id: 'hair', label: 'Cabelo', icon: '💇' },
  { id: 'top', label: 'Superior', icon: '👕' },
  { id: 'bottom', label: 'Inferior', icon: '👖' },
  { id: 'shoes', label: 'Sapatos', icon: '👟' },
  { id: 'accessory', label: 'Acessórios', icon: '✨' },
  { id: 'mood', label: 'Humor', icon: '😊' },
  { id: 'emotes', label: 'Emotes', icon: '🎭' },
  { id: 'skin', label: 'Pele', icon: '🎨' },
];

const EMOTE_SECTIONS: { category: ItemCategory; title: string; hint: string }[] = [
  { category: 'emote', title: '🎭 Individual', hint: 'Você faz sozinho no lobby' },
  { category: 'poke', title: '🤝 Em dupla', hint: 'Interação com outro jogador' },
  { category: 'group_emote', title: '👥 Em grupo (2+)', hint: 'A sala toda (ou os escolhidos) entra junto' },
];

export function AvatarEditor({
  initialConfig,
  catalog,
  ownedIds,
  coins,
  onPurchased,
  onChangePreview,
  onSaved,
  onGoToShop,
  onClose,
}: AvatarEditorProps) {
  const [draft, setDraft] = useState<NormalizedAvatarConfig>(() =>
    normalizeAvatarConfig(initialConfig)
  );
  const [tab, setTab] = useState<EditorTab>('hair');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [buyingColorId, setBuyingColorId] = useState<string | null>(null);

  useEffect(() => {
    onChangePreview(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const isUnlocked = (item: CatalogItem) => item.is_default || ownedIds.has(item.id);
  const byId = useMemo(() => new Map(catalog.map((i) => [i.id, i])), [catalog]);

  // Itens bloqueados que estao so no provador (preview): nao podem salvar.
  // Cor de peca e por variacao: vale a variacao daquela peca (ou a cor
  // dye_* antiga, passe legado). Descalco nao tem variacao, nao bloqueia.
  const lockedInDraft = useMemo(() => {
    const locked: CatalogItem[] = [];
    const plainSlots: (keyof NormalizedAvatarConfig)[] = [
      'hair', 'hairColor', 'top', 'bottom', 'shoes', 'accessory', 'mood',
    ];
    for (const slot of plainSlots) {
      const item = byId.get(draft[slot] as string);
      if (item && !isUnlocked(item)) locked.push(item);
    }
    const colorSlots = [
      { pieceId: draft.top, colorId: draft.topColor },
      { pieceId: draft.bottom, colorId: draft.bottomColor },
      { pieceId: draft.shoes, colorId: draft.shoesColor },
    ];
    for (const { pieceId, colorId } of colorSlots) {
      if (pieceId === 'shoe_barefoot') continue;
      const piece = byId.get(pieceId);
      const color = byId.get(colorId);
      if (piece && color && !isPieceColorUnlocked(pieceId, color, ownedIds)) {
        locked.push(variationItem(piece, color, byId));
      }
    }
    return locked;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, byId, ownedIds]);

  // Equipado primeiro, depois possuídos/grátis por preço, bloqueados por preço.
  const sortItems = (items: CatalogItem[], selectedId?: string) =>
    [...items].sort((a, b) => {
      const rank = (i: CatalogItem) =>
        i.id === selectedId ? 0 : isUnlocked(i) ? 1 : 2;
      return rank(a) - rank(b) || a.price_coins - b.price_coins || a.name.localeCompare(b.name);
    });

  const itemsInTab =
    tab !== 'skin' && tab !== 'emotes'
      ? sortItems(catalog.filter((i) => i.category === tab), draft[tab])
      : [];
  const ownedInTab = itemsInTab.filter(isUnlocked);
  const lockedInTab = itemsInTab.filter((i) => !isUnlocked(i));

  const hairColors = sortItems(
    catalog.filter((i) => i.category === 'hair_color'),
    draft.hairColor
  );
  const clothesDyes = catalog
    .filter((i) => i.category === 'clothes_color')
    .sort(
      (a, b) => PIECE_COLOR_ORDER.indexOf(a.id) - PIECE_COLOR_ORDER.indexOf(b.id)
    );
  const dyeFieldByTab: Partial<Record<EditorTab, 'topColor' | 'bottomColor' | 'shoesColor'>> = {
    top: 'topColor',
    bottom: 'bottomColor',
    shoes: 'shoesColor',
  };
  const dyeField = dyeFieldByTab[tab];

  function handleRandomizeUnlocked() {
    const pickUnlocked = (cat: CatalogItem['category'], fallback: string) => {
      const list = catalog.filter((i) => i.category === cat && isUnlocked(i));
      if (list.length === 0) return fallback;
      return list[Math.floor(Math.random() * list.length)].id;
    };
    const randomSkin = SKIN_PALETTE[Math.floor(Math.random() * SKIN_PALETTE.length)].hex;
    // Variacao sorteada so entre as possuídas daquela peca (ou original).
    const pickPieceColor = (pieceId: string) => {
      if (pieceId === 'shoe_barefoot') return 'dye_original';
      const list = clothesDyes.filter((c) => isPieceColorUnlocked(pieceId, c, ownedIds));
      if (list.length === 0) return 'dye_original';
      return list[Math.floor(Math.random() * list.length)].id;
    };
    const top = pickUnlocked('top', draft.top);
    const bottom = pickUnlocked('bottom', draft.bottom);
    const shoes = pickUnlocked('shoes', draft.shoes);
    setDraft({
      skin: randomSkin,
      hair: pickUnlocked('hair', draft.hair),
      hairColor: pickUnlocked('hair_color', draft.hairColor),
      top,
      bottom,
      shoes,
      topColor: pickPieceColor(top),
      bottomColor: pickPieceColor(bottom),
      shoesColor: pickPieceColor(shoes),
      accessory: pickUnlocked('accessory', draft.accessory),
      mood: pickUnlocked('mood', draft.mood),
    });
    setFeedback(null);
  }

  async function handleBuyColor(item: CatalogItem) {
    setBuyingColorId(item.id);
    setFeedback(null);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('buy_item', { p_item_id: item.id });
      if (error) throw error;
      onPurchased(item.id, data.remaining_coins);
      setFeedback(
        item.category === 'variant'
          ? `Variação desbloqueada: ${item.name}! ✨`
          : `Cor ${item.name} desbloqueada! ✨`
      );
    } catch (err: any) {
      setFeedback(err.message || 'Erro ao desbloquear a variação.');
    } finally {
      setBuyingColorId(null);
    }
  }

  async function handleSave() {
    if (lockedInDraft.length > 0) {
      setFeedback(
        `Você está testando ${lockedInDraft.map((i) => i.name).join(', ')}. Desbloqueie para salvar esse visual.`
      );
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('update_avatar_config', {
        p_skin: draft.skin,
        p_hair: draft.hair,
        p_hair_color: draft.hairColor,
        p_top: draft.top,
        p_bottom: draft.bottom,
        p_shoes: draft.shoes,
        p_top_color: draft.topColor,
        p_bottom_color: draft.bottomColor,
        p_shoes_color: draft.shoesColor,
        p_accessory: draft.accessory,
        p_mood: draft.mood,
      });
      if (error) throw error;
      onSaved(normalizeAvatarConfig(data as AvatarConfig));
      setFeedback('Visual salvo! ✨');
    } catch (err: any) {
      setFeedback(err.message || 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  const renderItemCard = (item: CatalogItem, selected: boolean, onClick: () => void) => {
    const unlocked = isUnlocked(item);
    return (
      <button
        key={item.id}
        type="button"
        onClick={onClick}
        className={`relative flex min-h-[104px] flex-col items-center gap-1 rounded-2xl border p-2.5 text-center transition active:scale-[0.98] ${
          selected
            ? 'border-violet-300 bg-gradient-to-b from-violet-600/45 to-violet-900/40 ring-1 ring-violet-300/70'
            : unlocked
            ? 'border-white/10 bg-white/5 hover:border-violet-400/50 hover:bg-white/10'
            : 'border-white/5 bg-black/35 hover:border-amber-400/50'
        }`}
      >
        {selected && (
          <span
            className={`absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase ${
              unlocked ? 'bg-violet-400 text-zinc-950' : 'bg-amber-400 text-zinc-950'
            }`}
          >
            {unlocked ? <Check className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {unlocked ? 'Equipado' : 'Testando'}
          </span>
        )}
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-2xl text-[26px] leading-none ${
            selected ? 'bg-white/20' : 'bg-white/5'
          } ${unlocked ? '' : 'opacity-80 saturate-50'}`}
        >
          {itemIcon(item)}
        </span>
        <span className="w-full truncate text-xs font-black text-white">{item.name}</span>
        <span className="line-clamp-2 w-full text-[10px] leading-tight text-zinc-400">
          {item.description}
        </span>
        <span className="mt-auto pt-0.5">
          {unlocked ? (
            <span className="text-[10px] font-black uppercase text-emerald-400">
              {item.is_default ? 'Grátis' : 'Seu ✓'}
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-black text-amber-300">
              <Lock className="h-3 w-3" /> <Coins className="h-3 w-3" /> {item.price_coins}
            </span>
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="arcade-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wide">
          <Sparkles className="h-4 w-4 text-violet-400" />
          Avatar
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRandomizeUnlocked}
            className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 min-h-[44px] text-[11px] font-bold text-zinc-200 hover:bg-white/20"
            title="Aleatorizar com seus itens desbloqueados"
          >
            <Shuffle className="h-3.5 w-3.5 text-amber-300" /> Aleatório
          </button>
          <button
            onClick={onClose}
            className="rounded-lg bg-white/5 min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-300 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <CategoryTabBar
        tabs={TABS}
        value={tab}
        onChange={setTab}
        activeClassName="bg-violet-600 font-black text-white shadow-lg shadow-violet-600/30"
        ariaLabel="Categorias do avatar"
      />

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [scrollbar-width:auto] [scrollbar-color:rgba(167,139,250,0.75)_rgba(255,255,255,0.06)] [&::-webkit-scrollbar]:w-3.5 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-violet-400/70 [&::-webkit-scrollbar-thumb:hover]:bg-violet-300/90 space-y-3 scroll-smooth p-3 pr-2">
        {tab === 'emotes' ? (
          <>
            <p className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
              🎭 <b>Emotes do BuddyPoke:</b> individual, em dupla e em grupo para usar no
              lobby. Toque num emote para abrir a loja já nele, testar a animação no palco e
              comprar.
            </p>
            {EMOTE_SECTIONS.map((section) => {
              const items = sortItems(
                catalog.filter((i) => i.category === section.category)
              );
              if (items.length === 0) return null;
              return (
                <CollapsibleSection
                  key={section.category}
                  title={`${section.title} — ${section.hint}`}
                  count={items.length}
                >
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((item) =>
                      renderItemCard(item, false, () => onGoToShop(section.category))
                    )}
                  </div>
                </CollapsibleSection>
              );
            })}
          </>
        ) : tab === 'skin' ? (
          <div className="grid grid-cols-2 gap-2">
            {SKIN_PALETTE.map((s) => {
              const selected = draft.skin.toLowerCase() === s.hex.toLowerCase();
              return (
                <button
                  key={s.hex}
                  onClick={() => setDraft((d) => ({ ...d, skin: s.hex }))}
                  className={`flex items-center gap-2.5 rounded-2xl border p-3 text-xs font-bold transition ${
                    selected
                      ? 'border-violet-300 bg-violet-600/30 text-white ring-1 ring-violet-300/60'
                      : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <span
                    className="h-9 w-9 shrink-0 rounded-full border-2 border-white/40"
                    style={{ backgroundColor: s.hex }}
                  />
                  <span>{s.name}</span>
                  {selected && <Check className="ml-auto h-4 w-4 text-violet-300" />}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            {tab === 'hair' && (
              <PieceColorPalette
                title={`Cor do cabelo${byId.get(draft.hair) ? ` — ${byId.get(draft.hair)!.name}` : ''}`}
                colors={hairColors}
                selectedId={draft.hairColor}
                ownedIds={ownedIds}
                coins={coins}
                buyingId={buyingColorId}
                hexOf={(i) => HAIR_COLOR_HEX[i.id] || '#2e2733'}
                onPick={(i) => setDraft((d) => ({ ...d, hairColor: i.id }))}
                onBuy={handleBuyColor}
              />
            )}

            {dyeField && draft[tab] !== 'shoe_barefoot' && byId.get(draft[tab]) && (
              <PieceColorPalette
                title={`Variações de cor — ${byId.get(draft[tab])!.name}`}
                colors={clothesDyes}
                selectedId={draft[dyeField]}
                ownedIds={ownedIds}
                coins={coins}
                buyingId={buyingColorId}
                hexOf={(i) => CLOTHES_DYE_HEX[i.id] || '#e5e7eb'}
                onPick={(i) => setDraft((d) => ({ ...d, [dyeField]: i.id }))}
                onBuy={handleBuyColor}
                purchaseItemFor={(color) =>
                  variationItem(byId.get(draft[tab])!, color, byId)
                }
                isColorUnlocked={(color) =>
                  isPieceColorUnlocked(draft[tab], color, ownedIds)
                }
                buyNoun="variação"
              />
            )}

            {(['hair', 'top', 'bottom', 'shoes', 'accessory'] as EditorTab[]).includes(tab)
              ? groupItemsByTheme(itemsInTab).map(({ theme, items }) => (
                  <CollapsibleSection
                    key={`${tab}-${theme.id}`}
                    title={`${theme.icon} ${theme.label}`}
                    count={items.length}
                  >
                    <div className="grid grid-cols-2 gap-2">
                      {items.map((item) =>
                        renderItemCard(item, draft[tab] === item.id, () =>
                          setDraft((d) => ({ ...d, [tab]: item.id }))
                        )
                      )}
                    </div>
                  </CollapsibleSection>
                ))
              : (
                <>
                  {ownedInTab.length > 0 && (
                    <CollapsibleSection
                      key={`${tab}-seus`}
                      title="✅ Seus itens"
                      count={ownedInTab.length}
                    >
                      <div className="grid grid-cols-2 gap-2">
                        {ownedInTab.map((item) =>
                          renderItemCard(item, draft[tab] === item.id, () =>
                            setDraft((d) => ({ ...d, [tab]: item.id }))
                          )
                        )}
                      </div>
                    </CollapsibleSection>
                  )}

                  {lockedInTab.length > 0 && (
                    <CollapsibleSection
                      key={`${tab}-loja`}
                      title="🛍️ Na loja — toque para testar"
                      count={lockedInTab.length}
                    >
                      <div className="grid grid-cols-2 gap-2">
                        {lockedInTab.map((item) =>
                          renderItemCard(item, draft[tab] === item.id, () =>
                            setDraft((d) => ({ ...d, [tab]: item.id }))
                          )
                        )}
                      </div>
                    </CollapsibleSection>
                  )}
                </>
              )}

            {itemsInTab.length === 0 && (
              <p className="py-8 text-center text-xs font-semibold text-zinc-500">
                Nada por aqui ainda.
              </p>
            )}
          </>
        )}
      </div>

      <div className="shrink-0 space-y-1.5 border-t border-white/10 p-3">
        {lockedInDraft.length > 0 ? (
          <>
            <p className="text-center text-[11px] font-semibold text-amber-300">
              👁️ Testando: {lockedInDraft.map((i) => i.name).join(', ')} — compre para salvar
              esse visual.
            </p>
            {lockedInDraft.some(
              (i) => i.category !== 'clothes_color' && i.category !== 'hair_color' && i.category !== 'variant'
            ) && (
            <button
              type="button"
              onClick={() =>
                onGoToShop(
                  lockedInDraft.find(
                    (i) => i.category !== 'clothes_color' && i.category !== 'hair_color' && i.category !== 'variant'
                  )!.category
                )
              }
              className="arcade-btn-gold flex w-full items-center justify-center gap-2 rounded-xl min-h-[48px] py-3 text-xs font-black uppercase tracking-wider"
            >
              <ShoppingBag className="h-4 w-4" /> Comprar na loja
            </button>
            )}
          </>
        ) : (
          feedback && (
            <p className="text-center text-[11px] font-semibold text-emerald-300">{feedback}</p>
          )
        )}
        <button
          onClick={handleSave}
          disabled={saving}
          className="arcade-btn-violet flex w-full items-center justify-center gap-2 rounded-xl min-h-[48px] py-3 text-xs font-black uppercase tracking-wider disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Visual'}
        </button>
      </div>
    </div>
  );
}
