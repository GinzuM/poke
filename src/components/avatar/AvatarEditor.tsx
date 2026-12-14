'use client';

import React, { useEffect, useState } from 'react';
import { Lock, Check, Save, Sparkles, X, Shuffle } from 'lucide-react';
import { AvatarConfig, CatalogItem, NormalizedAvatarConfig } from '@/types/database';
import { CLOTHES_DYE_HEX, HAIR_COLOR_HEX, normalizeAvatarConfig, SKIN_PALETTE } from '@/lib/catalog';
import { getSupabase } from '@/lib/supabase/client';

interface AvatarEditorProps {
  initialConfig: AvatarConfig;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  onChangePreview: (draft: NormalizedAvatarConfig) => void;
  onSaved: (newConfig: NormalizedAvatarConfig) => void;
  onGoToShop: () => void;
  onClose: () => void;
}

type EditorTab = 'hair' | 'top' | 'bottom' | 'shoes' | 'accessory' | 'mood' | 'skin';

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
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    onChangePreview(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const isUnlocked = (item: CatalogItem) => item.is_default || ownedIds.has(item.id);
  const itemsInTab = catalog.filter((i) => i.category === tab);
  const hairColors = catalog.filter((i) => i.category === 'hair_color');
  const clothesDyes = catalog.filter((i) => i.category === 'clothes_color');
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
      setFeedback('Visual salvo!');
    } catch (err: any) {
      setFeedback(err.message || 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'hair', label: 'Cabelo' },
    { id: 'top', label: 'Superior' },
    { id: 'bottom', label: 'Inferior' },
    { id: 'shoes', label: 'Sapatos' },
    { id: 'accessory', label: 'Acess.' },
    { id: 'mood', label: 'Humor' },
    { id: 'skin', label: 'Pele' },
  ];

  return (
    <div className="arcade-glass rounded-2xl flex flex-col h-full overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 font-black text-sm tracking-wide uppercase">
          <Sparkles className="w-4 h-4 text-violet-400" />
          Avatar
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRandomizeUnlocked}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 text-zinc-200"
            title="Aleatorizar com seus itens desbloqueados"
          >
            <Shuffle className="w-3.5 h-3.5 text-amber-300" /> Aleatório
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-3 pt-2 pb-1 flex gap-1.5 overflow-x-auto thin-scroll shrink-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 transition ${
              tab === t.id
                ? 'bg-violet-600 text-white shadow'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-3 space-y-3">
        {tab === 'hair' && hairColors.length > 0 && (
          <div className="space-y-1.5 pb-2 border-b border-white/10">
            <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
              Cor do Cabelo
            </div>
            <div className="flex flex-wrap gap-2">
              {hairColors.map((col) => {
                const unlocked = isUnlocked(col);
                const selected = draft.hairColor === col.id;
                const hex = HAIR_COLOR_HEX[col.id] || '#2e2733';
                return (
                  <button
                    key={col.id}
                    type="button"
                    title={unlocked ? col.name : `${col.name} (${col.price_coins} moedas)`}
                    onClick={() => {
                      if (unlocked) {
                        setDraft((d) => ({ ...d, hairColor: col.id }));
                      } else {
                        onGoToShop();
                      }
                    }}
                    className={`relative w-8 h-8 rounded-full border-2 transition flex items-center justify-center ${
                      selected
                        ? 'border-white scale-110 ring-2 ring-violet-400'
                        : unlocked
                        ? 'border-white/30 hover:scale-105'
                        : 'border-white/15 opacity-55 hover:opacity-90'
                    }`}
                    style={{ backgroundColor: hex }}
                  >
                    {!unlocked && <Lock className="w-3 h-3 text-white drop-shadow" />}
                    {selected && unlocked && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {dyeField && clothesDyes.length > 0 && (
          <div className="space-y-1.5 pb-2 border-b border-white/10">
            <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
              Tintura da roupa
            </div>
            <div className="flex flex-wrap gap-2">
              {clothesDyes.map((dye) => {
                const unlocked = isUnlocked(dye);
                const selected = draft[dyeField] === dye.id;
                const hex = CLOTHES_DYE_HEX[dye.id] || '#e5e7eb';
                return (
                  <button
                    key={dye.id}
                    type="button"
                    title={unlocked ? dye.name : `${dye.name} (${dye.price_coins} moedas)`}
                    onClick={() => {
                      if (unlocked) {
                        setDraft((d) => ({ ...d, [dyeField]: dye.id }));
                      } else {
                        onGoToShop();
                      }
                    }}
                    className={`relative w-8 h-8 rounded-full border-2 transition flex items-center justify-center ${
                      selected
                        ? 'border-white scale-110 ring-2 ring-violet-400'
                        : unlocked
                        ? 'border-white/30 hover:scale-105'
                        : 'border-white/15 opacity-55 hover:opacity-90'
                    }`}
                    style={
                      dye.id === 'dye_original'
                        ? { background: 'linear-gradient(135deg,#f8fafc 50%,#2b2135 50%)' }
                        : { backgroundColor: hex }
                    }
                  >
                    {!unlocked && <Lock className="w-3 h-3 text-white drop-shadow" />}
                    {selected && unlocked && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-zinc-500">
              A tintura comprada vale para superior, inferior e sapatos.
            </p>
          </div>
        )}

        {tab === 'skin' ? (
          <div className="grid grid-cols-2 gap-2">
            {SKIN_PALETTE.map((s) => (
              <button
                key={s.hex}
                onClick={() => setDraft((d) => ({ ...d, skin: s.hex }))}
                className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-xs font-bold transition ${
                  draft.skin.toLowerCase() === s.hex.toLowerCase()
                    ? 'border-violet-400 bg-violet-600/25 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                <span
                  className="w-6 h-6 rounded-full border-2 border-white/40 shrink-0"
                  style={{ backgroundColor: s.hex }}
                />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {itemsInTab.map((item) => {
              const unlocked = isUnlocked(item);
              const selected = draft[tab] === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (unlocked) {
                      setDraft((d) => ({ ...d, [tab]: item.id }));
                    } else {
                      onGoToShop();
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between gap-1 ${
                    selected
                      ? 'border-violet-400 bg-violet-600/25'
                      : unlocked
                      ? 'border-white/10 bg-white/5 hover:border-white/25'
                      : 'border-white/5 bg-black/30 opacity-65 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold truncate">{item.name}</span>
                    {selected ? (
                      <Check className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                    ) : !unlocked ? (
                      <span className="text-[10px] font-bold flex items-center gap-0.5 text-amber-400 shrink-0">
                        <Lock className="w-3 h-3" /> {item.price_coins}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[10px] text-zinc-400 line-clamp-2">{item.description}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-3 border-t border-white/10 space-y-1.5 shrink-0">
        {feedback && (
          <p className="text-[11px] text-center text-emerald-300 font-semibold">{feedback}</p>
        )}
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-2.5 rounded-xl arcade-btn-violet font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Salvando...' : 'Salvar Visual'}
        </button>
      </div>
    </div>
  );
}
