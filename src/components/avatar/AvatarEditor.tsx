'use client';

import React, { useEffect, useState } from 'react';
import { Lock, Check, Save, Sparkles, X } from 'lucide-react';
import { AvatarConfig, CatalogItem } from '@/types/database';
import { DEFAULT_AVATAR, SKIN_PALETTE } from '@/lib/catalog';
import { getSupabase } from '@/lib/supabase/client';

interface AvatarEditorProps {
  initialConfig: AvatarConfig;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  onChangePreview: (draft: AvatarConfig) => void;
  onSaved: (newConfig: AvatarConfig) => void;
  onGoToShop: () => void;
  onClose: () => void;
}

type EditorTab = 'skin' | 'hair' | 'outfit' | 'accessory' | 'mood';

export function AvatarEditor({
  initialConfig,
  catalog,
  ownedIds,
  onChangePreview,
  onSaved,
  onGoToShop,
  onClose,
}: AvatarEditorProps) {
  const [draft, setDraft] = useState<AvatarConfig>(initialConfig || DEFAULT_AVATAR);
  const [tab, setTab] = useState<EditorTab>('hair');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    onChangePreview(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const isUnlocked = (item: CatalogItem) => item.is_default || ownedIds.has(item.id);
  const itemsInTab = catalog.filter((i) => i.category === tab);

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('update_avatar_config', {
        p_skin: draft.skin,
        p_hair: draft.hair,
        p_outfit: draft.outfit,
        p_accessory: draft.accessory,
        p_mood: draft.mood,
      });
      if (error) throw error;
      onSaved(data as AvatarConfig);
      setFeedback('Visual salvo!');
    } catch (err: any) {
      setFeedback(err.message || 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'hair', label: 'Cabelo' },
    { id: 'outfit', label: 'Roupa' },
    { id: 'accessory', label: 'Acessório' },
    { id: 'mood', label: 'Humor' },
    { id: 'skin', label: 'Pele' },
  ];

  return (
    <div className="arcade-glass rounded-2xl flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2 font-black text-sm tracking-wide uppercase">
          <Sparkles className="w-4 h-4 text-violet-400" />
          Avatar
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Categorias */}
      <div className="px-3 pt-2.5 pb-1 flex gap-1.5 overflow-x-auto thin-scroll shrink-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition ${
              tab === t.id
                ? 'bg-violet-600 text-white shadow'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Grade de itens */}
      <div className="flex-1 overflow-y-auto thin-scroll p-3">
        {tab === 'skin' ? (
          <div className="grid grid-cols-2 gap-2">
            {SKIN_PALETTE.map((s) => (
              <button
                key={s.hex}
                onClick={() => setDraft((d) => ({ ...d, skin: s.hex }))}
                className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-xs font-bold transition ${
                  draft.skin === s.hex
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
                      : 'border-white/5 bg-black/30 opacity-70 hover:opacity-100'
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

      {/* Footer Salvar */}
      <div className="p-3 border-t border-white/10 space-y-1.5 shrink-0">
        {feedback && <p className="text-[11px] text-center text-emerald-300 font-semibold">{feedback}</p>}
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
