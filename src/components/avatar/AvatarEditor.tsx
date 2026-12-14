'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Check, Save, Sparkles, X, Shuffle, Search, Coins, ShoppingBag, Eye } from 'lucide-react';
import { AvatarConfig, CatalogItem, ItemCategory, NormalizedAvatarConfig } from '@/types/database';
import { CLOTHES_DYE_HEX, HAIR_COLOR_HEX, normalizeAvatarConfig, SKIN_PALETTE } from '@/lib/catalog';
import { itemIcon } from '@/lib/itemIcons';
import { getSupabase } from '@/lib/supabase/client';

interface AvatarEditorProps {
  initialConfig: AvatarConfig;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  onChangePreview: (draft: NormalizedAvatarConfig) => void;
  onSaved: (newConfig: NormalizedAvatarConfig) => void;
  /** Abre a loja; com categoria, ja abre filtrada nela (ex.: 'emote'). */
  onGoToShop: (category?: ItemCategory) => void;
  onClose: () => void;
}

type EditorTab = 'hair' | 'top' | 'bottom' | 'shoes' | 'accessory' | 'mood' | 'skin' | 'actions';

const TABS: { id: EditorTab; label: string; icon: string }[] = [
  { id: 'hair', label: 'Cabelo', icon: '💇' },
  { id: 'top', label: 'Superior', icon: '👕' },
  { id: 'bottom', label: 'Inferior', icon: '👖' },
  { id: 'shoes', label: 'Sapatos', icon: '👟' },
  { id: 'accessory', label: 'Acess.', icon: '✨' },
  { id: 'mood', label: 'Humor', icon: '😊' },
  { id: 'actions', label: 'Ações', icon: '🎭' },
  { id: 'skin', label: 'Pele', icon: '🎨' },
];

const ACTION_SECTIONS: { category: ItemCategory; title: string; hint: string }[] = [
  { category: 'emote', title: '🎭 Emotes solo', hint: 'Você faz sozinho no lobby' },
  { category: 'poke', title: '🤝 Pokes em dupla', hint: 'Interação com outro jogador' },
  { category: 'group_emote', title: '👥 Grupo 2+', hint: 'A sala toda (ou os escolhidos) entra junto' },
];

export function AvatarEditor({
  initialConfig,
  catalog,
  ownedIds,
  onChangePreview,
  onSaved,
  onGoToShop,
  onClose,
}: AvatarEditorProps) {
  const [draft, setDraft] = useState<NormalizedAvatarConfig>(() =>
    normalizeAvatarConfig(initialConfig)
  );
  const [tab, setTab] = useState<EditorTab>('hair');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    onChangePreview(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const isUnlocked = (item: CatalogItem) => item.is_default || ownedIds.has(item.id);
  const byId = useMemo(() => new Map(catalog.map((i) => [i.id, i])), [catalog]);

  // Itens bloqueados que estao so no provador (preview): nao podem salvar.
  const lockedInDraft = useMemo(() => {
    const slots: (keyof NormalizedAvatarConfig)[] = [
      'hair', 'hairColor', 'top', 'bottom', 'shoes',
      'topColor', 'bottomColor', 'shoesColor', 'accessory', 'mood',
    ];
    return slots
      .map((s) => byId.get(draft[s] as string))
      .filter((i): i is CatalogItem => !!i && !isUnlocked(i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, byId, ownedIds]);

  const matchesSearch = (item: CatalogItem) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  };

  // Equipado primeiro, depois possuídos/grátis por preço, bloqueados por preço.
  const sortItems = (items: CatalogItem[], selectedId?: string) =>
    [...items].sort((a, b) => {
      const rank = (i: CatalogItem) =>
        i.id === selectedId ? 0 : isUnlocked(i) ? 1 : 2;
      return rank(a) - rank(b) || a.price_coins - b.price_coins || a.name.localeCompare(b.name);
    });

  const itemsInTab =
    tab !== 'skin' && tab !== 'actions'
      ? sortItems(catalog.filter((i) => i.category === tab && matchesSearch(i)), draft[tab])
      : [];
  const ownedInTab = itemsInTab.filter(isUnlocked);
  const lockedInTab = itemsInTab.filter((i) => !isUnlocked(i));

  const hairColors = sortItems(
    catalog.filter((i) => i.category === 'hair_color'),
    draft.hairColor
  );
  const clothesDyes = sortItems(
    catalog.filter((i) => i.category === 'clothes_color'),
    undefined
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
    setDraft({
      skin: randomSkin,
      hair: pickUnlocked('hair', draft.hair),
      hairColor: pickUnlocked('hair_color', draft.hairColor),
      top: pickUnlocked('top', draft.top),
      bottom: pickUnlocked('bottom', draft.bottom),
      shoes: pickUnlocked('shoes', draft.shoes),
      topColor: pickUnlocked('clothes_color', draft.topColor),
      bottomColor: pickUnlocked('clothes_color', draft.bottomColor),
      shoesColor: pickUnlocked('clothes_color', draft.shoesColor),
      accessory: pickUnlocked('accessory', draft.accessory),
      mood: pickUnlocked('mood', draft.mood),
    });
    setFeedback(null);
  }

  async function handleSave() {
    if (lockedInDraft.length > 0) {
      setFeedback(
        `Você está testando ${lockedInDraft.map((i) => i.name).join(', ')}. Compre na loja para salvar esse visual.`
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

  const renderColorRow = (
    title: string,
    items: CatalogItem[],
    selectedId: string,
    hexOf: (i: CatalogItem) => string,
    onPick: (i: CatalogItem) => void
  ) => (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/25 p-3">
      <div className="text-[10px] font-black uppercase tracking-wider text-zinc-300">{title}</div>
      <div className="flex flex-wrap gap-2">
        {items.map((col) => {
          const unlocked = isUnlocked(col);
          const selected = selectedId === col.id;
          return (
            <button
              key={col.id}
              type="button"
              title={unlocked ? col.name : `${col.name} — testar (${col.price_coins} moedas na loja)`}
              onClick={() => onPick(col)}
              className="flex w-11 flex-col items-center gap-0.5"
            >
              <span
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                  selected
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
                {selected && unlocked && <Check className="h-4 w-4 text-white drop-shadow" />}
                {selected && !unlocked && <Eye className="h-4 w-4 text-white drop-shadow" />}
              </span>
              <span
                className={`text-[9px] font-bold leading-none ${
                  unlocked ? 'text-zinc-400' : 'text-amber-400'
                }`}
              >
                {unlocked ? col.name : `🪙 ${col.price_coins}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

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

  const sectionTitle = (text: string, count: number) => (
    <div className="flex items-center gap-2 pt-1">
      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-300">{text}</span>
      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-black text-zinc-300">
        {count}
      </span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );

  return (
    <div className="arcade-glass flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wide">
          <Sparkles className="h-4 w-4 text-violet-400" />
          Avatar
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRandomizeUnlocked}
            className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:bg-white/20"
            title="Aleatorizar com seus itens desbloqueados"
          >
            <Shuffle className="h-3.5 w-3.5 text-amber-300" /> Aleatório
          </button>
          <button
            onClick={onClose}
            className="rounded-lg bg-white/5 p-1.5 text-zinc-300 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="thin-scroll flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-1 pt-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
              tab === t.id
                ? 'bg-violet-600 text-white shadow'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <span aria-hidden>{t.icon}</span> {t.label}
          </button>
        ))}
      </div>

      {tab !== 'skin' && (
        <div className="shrink-0 px-3 pb-1 pt-1.5">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar item..."
              className="w-full bg-transparent text-xs font-semibold text-white outline-none placeholder:text-zinc-500"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="text-zinc-400">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
        </div>
      )}

      <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-3">
        {tab === 'actions' ? (
          <>
            <p className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
              🎭 <b>Ações do BuddyPoke:</b> emotes, pokes em dupla e ações de grupo para usar no
              lobby. Toque numa ação para abrir a loja já nela, testar a animação no palco e
              comprar.
            </p>
            {ACTION_SECTIONS.map((section) => {
              const items = sortItems(
                catalog.filter((i) => i.category === section.category && matchesSearch(i))
              );
              if (items.length === 0) return null;
              return (
                <div key={section.category} className="space-y-2">
                  {sectionTitle(`${section.title} — ${section.hint}`, items.length)}
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((item) =>
                      renderItemCard(item, false, () => onGoToShop(section.category))
                    )}
                  </div>
                </div>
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
            {tab === 'hair' &&
              hairColors.length > 0 &&
              renderColorRow(
                '🎨 Cor do cabelo',
                hairColors,
                draft.hairColor,
                (i) => HAIR_COLOR_HEX[i.id] || '#2e2733',
                (i) => setDraft((d) => ({ ...d, hairColor: i.id }))
              )}

            {dyeField &&
              clothesDyes.length > 0 &&
              renderColorRow(
                '🫗 Tintura da roupa (vale p/ superior, inferior e sapatos)',
                clothesDyes,
                draft[dyeField],
                (i) => CLOTHES_DYE_HEX[i.id] || '#e5e7eb',
                (i) => setDraft((d) => ({ ...d, [dyeField]: i.id }))
              )}

            {ownedInTab.length > 0 && (
              <div className="space-y-2">
                {sectionTitle('✅ Seus itens', ownedInTab.length)}
                <div className="grid grid-cols-2 gap-2">
                  {ownedInTab.map((item) =>
                    renderItemCard(item, draft[tab] === item.id, () =>
                      setDraft((d) => ({ ...d, [tab]: item.id }))
                    )
                  )}
                </div>
              </div>
            )}

            {lockedInTab.length > 0 && (
              <div className="space-y-2">
                {sectionTitle('🛍️ Na loja — toque para testar', lockedInTab.length)}
                <div className="grid grid-cols-2 gap-2">
                  {lockedInTab.map((item) =>
                    renderItemCard(item, draft[tab] === item.id, () =>
                      setDraft((d) => ({ ...d, [tab]: item.id }))
                    )
                  )}
                </div>
              </div>
            )}

            {itemsInTab.length === 0 && (
              <p className="py-8 text-center text-xs font-semibold text-zinc-500">
                Nenhum item encontrado para “{search}”.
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
            <button
              type="button"
              onClick={() => onGoToShop(lockedInDraft[0].category)}
              className="arcade-btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black uppercase tracking-wider"
            >
              <ShoppingBag className="h-4 w-4" /> Comprar na loja
            </button>
          </>
        ) : (
          feedback && (
            <p className="text-center text-[11px] font-semibold text-emerald-300">{feedback}</p>
          )
        )}
        <button
          onClick={handleSave}
          disabled={saving}
          className="arcade-btn-violet flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black uppercase tracking-wider disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Visual'}
        </button>
      </div>
    </div>
  );
}
