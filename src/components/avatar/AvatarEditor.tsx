'use client';

import React, { useState } from 'react';
import { Lock, Check, Save } from 'lucide-react';
import { AvatarConfig, CatalogItem } from '@/types/database';
import { DEFAULT_AVATAR, SKIN_PALETTE } from '@/lib/catalog';
import { getSupabase } from '@/lib/supabase/client';
import { AvatarPreviewCanvas } from './AvatarPreviewCanvas';

interface AvatarEditorProps {
  initialConfig: AvatarConfig;
  catalog: CatalogItem[];
  ownedIds: Set<string>;
  onSaved: (newConfig: AvatarConfig) => void;
  onGoToShop: () => void;
}

type EditorTab = 'skin' | 'hair' | 'outfit' | 'accessory' | 'mood';

export function AvatarEditor({
  initialConfig,
  catalog,
  ownedIds,
  onSaved,
  onGoToShop,
}: AvatarEditorProps) {
  const [draft, setDraft] = useState<AvatarConfig>(initialConfig || DEFAULT_AVATAR);
  const [tab, setTab] = useState<EditorTab>('hair');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      setFeedback('Avatar salvo com sucesso.');
    } catch (err: any) {
      setFeedback(err.message || 'Erro ao salvar avatar.');
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'skin', label: 'Pele' },
    { id: 'hair', label: 'Cabelo' },
    { id: 'outfit', label: 'Roupa' },
    { id: 'accessory', label: 'Acessório' },
    { id: 'mood', label: 'Humor' },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-3">
        <AvatarPreviewCanvas config={draft} heightClass="h-72 md:h-80" />
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-2.5 rounded-lg bg-brand-accent hover:bg-violet-500 disabled:opacity-50 font-semibold flex items-center justify-center gap-2 transition"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Salvando...' : 'Salvar Avatar'}
        </button>
        {feedback && <p className="text-xs text-center text-violet-300">{feedback}</p>}
      </div>

      <div className="bg-brand-panel border border-brand-border rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                tab === t.id
                  ? 'bg-brand-accent text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'skin' ? (
          <div className="grid grid-cols-3 gap-2 pt-2">
            {SKIN_PALETTE.map((s) => (
              <button
                key={s.hex}
                onClick={() => setDraft((d) => ({ ...d, skin: s.hex }))}
                className={`p-3 rounded-lg border flex items-center gap-2 text-xs ${
                  draft.skin === s.hex
                    ? 'border-brand-accent bg-violet-950/40'
                    : 'border-brand-border bg-zinc-900/70'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full border border-white/30 shrink-0"
                  style={{ backgroundColor: s.hex }}
                />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto max-h-64 pr-1">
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
                  className={`p-3 rounded-lg border text-left transition ${
                    selected
                      ? 'border-brand-accent bg-violet-950/40'
                      : unlocked
                      ? 'border-brand-border bg-zinc-900/70 hover:border-zinc-500'
                      : 'border-zinc-800 bg-zinc-950/60 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{item.name}</span>
                    {selected ? (
                      <Check className="w-4 h-4 text-violet-400" />
                    ) : !unlocked ? (
                      <span className="text-[11px] flex items-center gap-1 text-amber-400">
                        <Lock className="w-3 h-3" /> {item.price_coins}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">{item.description}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
