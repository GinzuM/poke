'use client';

import React, { useEffect, useState } from 'react';
import { X, UserPlus, MessageSquare, Trophy } from 'lucide-react';
import { Minigame, MinigameStat, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';
import { getBadgeTier } from '@/lib/levels';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';

interface PlayerCardModalProps {
  profile: Profile;
  currentUserId: string;
  minigames: Minigame[];
  onClose: () => void;
  onOpenDM?: (target: Profile) => void;
}

export function PlayerCardModal({
  profile,
  currentUserId,
  minigames,
  onClose,
  onOpenDM,
}: PlayerCardModalProps) {
  const [stats, setStats] = useState<MinigameStat[]>([]);
  const [friendState, setFriendState] = useState<'none' | 'pending' | 'accepted'>('none');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();

    supabase
      .from('user_minigame_stats')
      .select('*')
      .eq('user_id', profile.id)
      .then(({ data }) => {
        if (data) setStats(data as MinigameStat[]);
      });

    if (profile.id !== currentUserId) {
      supabase
        .from('friendships')
        .select('*')
        .or(
          `and(requester_id.eq.${currentUserId},addressee_id.eq.${profile.id}),and(requester_id.eq.${profile.id},addressee_id.eq.${currentUserId})`
        )
        .maybeSingle()
        .then(({ data }) => {
          if (data) setFriendState(data.status as 'pending' | 'accepted');
        });
    }
  }, [profile.id, currentUserId]);

  async function handleAddFriend() {
    setActionMsg(null);
    const supabase = getSupabase();
    const { error } = await supabase.from('friendships').insert({
      requester_id: currentUserId,
      addressee_id: profile.id,
      status: 'pending',
    });
    if (error) {
      setActionMsg(error.message);
    } else {
      setFriendState('pending');
      setActionMsg('Pedido de amizade enviado.');
    }
  }

  const statByGame = new Map(stats.map((s) => [s.minigame_id, s]));

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-brand-panel border border-brand-border rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-brand-border">
          <div>
            <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
              {profile.username}
              <span className="text-xs px-2 py-0.5 rounded-full bg-brand-accent/20 text-violet-300 border border-brand-accent/40">
                Lv. {profile.global_level}
              </span>
            </h3>
            <p className="text-xs text-zinc-400">XP Global: {profile.global_xp}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <AvatarPreviewCanvas config={profile.avatar_config} heightClass="h-48" />

          <div>
            <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-zinc-400 mb-2">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Badges por Minigame
            </div>
            <div className="grid grid-cols-2 gap-2">
              {minigames.map((mg) => {
                const st = statByGame.get(mg.id);
                const lv = st?.level ?? 1;
                const tier = getBadgeTier(lv);
                return (
                  <div
                    key={mg.id}
                    className={`rounded-xl border p-2.5 text-center ${tier.borderClass} ${tier.bgClass}`}
                  >
                    <div className="text-xs font-medium text-zinc-200 truncate">{mg.name}</div>
                    <div className={`text-xl font-black mt-0.5 ${tier.textClass}`}>Lv. {lv}</div>
                    <div className="text-[10px] text-zinc-400">
                      {tier.label} • {st?.wins ?? 0} vitórias
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {profile.id !== currentUserId && (
            <div className="flex gap-2 pt-1">
              {friendState === 'none' && (
                <button
                  onClick={handleAddFriend}
                  className="flex-1 py-2 rounded-lg bg-brand-accent hover:bg-violet-500 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" /> Adicionar Amigo
                </button>
              )}
              {friendState === 'pending' && (
                <div className="flex-1 py-2 rounded-lg bg-zinc-800 text-zinc-300 text-xs font-medium text-center">
                  Pedido pendente
                </div>
              )}
              {friendState === 'accepted' && (
                <div className="flex-1 py-2 rounded-lg bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs font-medium text-center">
                  Amigos
                </div>
              )}

              {onOpenDM && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenDM(profile);
                  }}
                  className="flex-1 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4" /> Mensagem Privada
                </button>
              )}
            </div>
          )}

          {actionMsg && <p className="text-xs text-center text-violet-300">{actionMsg}</p>}
        </div>
      </div>
    </div>
  );
}
