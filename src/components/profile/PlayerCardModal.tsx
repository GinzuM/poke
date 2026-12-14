'use client';

import React, { useEffect, useState } from 'react';
import { X, UserPlus, MessageSquare, Trophy, Check, Pencil } from 'lucide-react';
import { Minigame, MinigameStat, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';
import { getBadgeTier, xpForNextLevel } from '@/lib/levels';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';

interface PlayerCardModalProps {
  profile: Profile;
  currentUserId: string;
  minigames: Minigame[];
  onClose: () => void;
  onOpenDM?: (target: Profile) => void;
  onUsernameUpdated?: (newUsername: string) => void;
}

export function PlayerCardModal({
  profile,
  currentUserId,
  minigames,
  onClose,
  onOpenDM,
  onUsernameUpdated,
}: PlayerCardModalProps) {
  const [stats, setStats] = useState<MinigameStat[]>([]);
  const [friendState, setFriendState] = useState<'none' | 'pending' | 'accepted'>('none');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [editingNick, setEditingNick] = useState(false);
  const [nickVal, setNickVal] = useState(profile.username);
  const isMe = profile.id === currentUserId;

  useEffect(() => {
    const supabase = getSupabase();

    supabase
      .from('user_minigame_stats')
      .select('*')
      .eq('user_id', profile.id)
      .then(({ data }) => {
        if (data) setStats(data as MinigameStat[]);
      });

    if (!isMe) {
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
  }, [profile.id, currentUserId, isMe]);

  async function handleAddFriend() {
    setActionMsg(null);
    const supabase = getSupabase();
    const { error } = await supabase.from('friendships').insert({
      requester_id: currentUserId,
      addressee_id: profile.id,
      status: 'pending',
    });
    if (error) {
      setActionMsg('Pedido já existente.');
    } else {
      setFriendState('pending');
      setActionMsg('Pedido enviado!');
    }
  }

  async function handleSaveNick(e: React.FormEvent) {
    e.preventDefault();
    setActionMsg(null);
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc('update_username', { p_username: nickVal });
    if (error) {
      setActionMsg(error.message);
    } else {
      onUsernameUpdated?.(data.username);
      setEditingNick(false);
      setActionMsg('Apelido atualizado!');
    }
  }

  const statByGame = new Map(stats.map((s) => [s.minigame_id, s]));
  const nextXp = xpForNextLevel(profile.global_level);
  const prevXp = (profile.global_level - 1) * (profile.global_level - 1) * 100;
  const pct = Math.min(100, Math.max(6, ((profile.global_xp - prevXp) / Math.max(1, nextXp - prevXp)) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-lg arcade-glass rounded-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="min-w-0 flex-1">
            {editingNick && isMe ? (
              <form onSubmit={handleSaveNick} className="flex items-center gap-1.5">
                <input
                  value={nickVal}
                  onChange={(e) => setNickVal(e.target.value)}
                  maxLength={20}
                  autoFocus
                  className="px-2.5 py-1 rounded-lg bg-black/50 border border-violet-400/60 text-sm font-bold w-40 focus:outline-none"
                />
                <button type="submit" className="p-1.5 rounded-lg bg-emerald-600 text-white">
                  <Check className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black truncate">{profile.username}</h3>
                <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-400 text-zinc-950">
                  LV {profile.global_level}
                </span>
                {isMe && (
                  <button
                    onClick={() => setEditingNick(true)}
                    className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white"
                    title="Alterar apelido"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-2">
              <div className="w-32 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-amber-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[10px] text-zinc-400 font-semibold">{profile.global_xp} XP</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto thin-scroll grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <AvatarPreviewCanvas config={profile.avatar_config} heightClass="h-44 sm:h-52" />

          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-zinc-400">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Badges
            </div>
            <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto thin-scroll pr-1">
              {[...minigames]
                .sort((a, b) => (statByGame.get(b.id)?.level ?? 1) - (statByGame.get(a.id)?.level ?? 1))
                .map((mg) => {
                const st = statByGame.get(mg.id);
                const lv = st?.level ?? 1;
                const tier = getBadgeTier(lv);
                return (
                  <div
                    key={mg.id}
                    className={`rounded-xl border p-2 text-center ${tier.borderClass} ${tier.bgClass}`}
                  >
                    <div className="text-[11px] font-bold text-zinc-200 truncate">{mg.name}</div>
                    <div className={`text-xl font-black leading-tight mt-0.5 ${tier.textClass}`}>
                      {lv}
                    </div>
                    <div className="text-[9px] text-zinc-400 uppercase">{tier.label}</div>
                  </div>
                );
              })}
            </div>

            {!isMe && (
              <div className="flex gap-2 pt-1">
                {friendState === 'none' && (
                  <button
                    onClick={handleAddFriend}
                    className="flex-1 py-2 rounded-xl arcade-btn-violet text-xs font-black flex items-center justify-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Amigo
                  </button>
                )}
                {friendState === 'pending' && (
                  <div className="flex-1 py-2 rounded-xl bg-white/5 text-zinc-300 text-xs font-bold text-center">
                    Pendente
                  </div>
                )}
                {friendState === 'accepted' && (
                  <div className="flex-1 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold text-center">
                    Amigos
                  </div>
                )}
                {onOpenDM && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenDM(profile);
                    }}
                    className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black flex items-center justify-center gap-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> DM
                  </button>
                )}
              </div>
            )}

            {actionMsg && <p className="text-[11px] text-center text-violet-300 font-semibold">{actionMsg}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
