'use client';

import React, { useEffect, useState } from 'react';
import { X, User, UserPlus, MessageSquare, Sparkles, Check, Clock } from 'lucide-react';
import { CatalogItem, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface LobbyPlayerMenuProps {
  target: Profile;
  currentUserId: string;
  pokes: CatalogItem[];
  onClose: () => void;
  onViewCard: (p: Profile) => void;
  onOpenDM: (p: Profile) => void;
  onSendPoke: (item: CatalogItem, targetId: string) => void;
}

export function LobbyPlayerMenu({
  target,
  currentUserId,
  pokes,
  onClose,
  onViewCard,
  onOpenDM,
  onSendPoke,
}: LobbyPlayerMenuProps) {
  const isMe = target.id === currentUserId;
  const [friendStatus, setFriendStatus] = useState<'none' | 'pending' | 'accepted'>('none');

  useEffect(() => {
    if (isMe) return;
    const supabase = getSupabase();
    supabase
      .from('friendships')
      .select('status')
      .or(
        `and(requester_id.eq.${currentUserId},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${currentUserId})`
      )
      .maybeSingle()
      .then(({ data }) => {
        if (data) setFriendStatus(data.status as 'pending' | 'accepted');
      });
  }, [currentUserId, target.id, isMe]);

  async function handleQuickAdd() {
    const supabase = getSupabase();
    const { error } = await supabase.from('friendships').insert({
      requester_id: currentUserId,
      addressee_id: target.id,
      status: 'pending',
    });
    if (!error) setFriendStatus('pending');
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs arcade-glass rounded-2xl overflow-hidden border border-violet-400/35 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho */}
        <div className="px-4 py-3 bg-gradient-to-r from-violet-950/70 to-indigo-950/50 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-black text-sm truncate">{target.username}</span>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 shrink-0">
              LV {target.global_level}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          {/* Acoes rapidas sociais */}
          <div className={`grid gap-2 ${isMe ? 'grid-cols-1' : 'grid-cols-3'}`}>
            <button
              onClick={() => {
                onClose();
                onViewCard(target);
              }}
              className="py-2.5 px-2 rounded-xl bg-white/10 hover:bg-violet-600/40 border border-white/10 hover:border-violet-400/50 text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition"
            >
              <User className="w-4 h-4 text-violet-300" />
              <span>Ver Cartão</span>
            </button>

            {!isMe && (
              <>
                <button
                  disabled={friendStatus !== 'none'}
                  onClick={handleQuickAdd}
                  className={`py-2.5 px-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition ${
                    friendStatus === 'accepted'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : friendStatus === 'pending'
                      ? 'bg-white/5 border-white/10 text-zinc-400'
                      : 'bg-white/10 hover:bg-emerald-600/35 border-white/10 hover:border-emerald-400/50 text-white'
                  }`}
                >
                  {friendStatus === 'accepted' ? (
                    <Check className="w-4 h-4 text-emerald-300" />
                  ) : friendStatus === 'pending' ? (
                    <Clock className="w-4 h-4 text-amber-300" />
                  ) : (
                    <UserPlus className="w-4 h-4 text-emerald-300" />
                  )}
                  <span>
                    {friendStatus === 'accepted'
                      ? 'Amigos'
                      : friendStatus === 'pending'
                      ? 'Pendente'
                      : '+ Amigo'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onClose();
                    onOpenDM(target);
                  }}
                  className="py-2.5 px-2 rounded-xl bg-white/10 hover:bg-sky-600/35 border border-white/10 hover:border-sky-400/50 text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition"
                >
                  <MessageSquare className="w-4 h-4 text-sky-300" />
                  <span>Privado</span>
                </button>
              </>
            )}
          </div>

          {/* Pokes em dupla direto no jogador clicado */}
          {!isMe && pokes.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[10px] font-black uppercase tracking-wider text-violet-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Mandar Poke (Grátis)
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto thin-scroll pr-0.5">
                {pokes.map((pk) => (
                  <button
                    key={pk.id}
                    onClick={() => {
                      onSendPoke(pk, target.id);
                      onClose();
                    }}
                    className="py-2 px-2.5 rounded-xl bg-violet-600/25 hover:bg-violet-600 border border-violet-400/35 text-xs font-bold transition"
                  >
                    {pk.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
