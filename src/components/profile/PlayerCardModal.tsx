'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, UserPlus, MessageSquare, Trophy, Check, Pencil, Crown, Gamepad2 } from 'lucide-react';
import { Minigame, MinigameStat, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';
import { getBadgeTier, xpForNextLevel, calcBadgeLevel, badgeProgress } from '@/lib/levels';
import { BadgeMedal } from '@/components/profile/BadgeMedal';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';

interface PlayerCardModalProps {
  profile: Profile;
  currentUserId: string;
  minigames: Minigame[];
  allowEditUsername?: boolean;
  onClose: () => void;
  onOpenDM?: (target: Profile) => void;
  onUsernameUpdated?: (newUsername: string) => void;
}

export function PlayerCardModal({
  profile,
  currentUserId,
  minigames,
  allowEditUsername = false,
  onClose,
  onOpenDM,
  onUsernameUpdated,
}: PlayerCardModalProps) {
  const [stats, setStats] = useState<MinigameStat[]>([]);
  const [friendState, setFriendState] = useState<'none' | 'pending' | 'accepted'>('none');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [editingNick, setEditingNick] = useState(false);
  const [nickVal, setNickVal] = useState(profile.username);
  const [savingNick, setSavingNick] = useState(false);

  const isMe = profile.id === currentUserId;
  // Apenas o proprio dono pode editar o apelido, e somente quando aberto pelo Perfil na Home
  const canEditNick = Boolean(allowEditUsername && isMe && onUsernameUpdated);

  useEffect(() => {
    setNickVal(profile.username);
    setEditingNick(false);
    setActionMsg(null);
  }, [profile.id, profile.username]);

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
    if (!canEditNick || savingNick) return;
    setSavingNick(true);
    setActionMsg(null);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('update_username', { p_username: nickVal });
      if (error) throw error;
      onUsernameUpdated?.(data.username);
      setEditingNick(false);
      setActionMsg('Apelido atualizado!');
    } catch (err: any) {
      setActionMsg(err.message || 'Erro ao alterar apelido.');
    } finally {
      setSavingNick(false);
    }
  }

  const statByGame = useMemo(
    () => new Map(stats.map((s) => [s.minigame_id, s])),
    [stats]
  );

  const sortedGames = useMemo(
    () =>
      [...minigames].sort(
        (a, b) =>
          calcBadgeLevel(statByGame.get(b.id)?.xp ?? 0) - calcBadgeLevel(statByGame.get(a.id)?.xp ?? 0) ||
          (statByGame.get(b.id)?.xp ?? 0) - (statByGame.get(a.id)?.xp ?? 0)
      ),
    [minigames, statByGame]
  );

  const totalWins = useMemo(() => stats.reduce((acc, s) => acc + (s.wins || 0), 0), [stats]);
  const totalPlayed = useMemo(
    () => stats.reduce((acc, s) => acc + (s.games_played || 0), 0),
    [stats]
  );

  const nextXp = xpForNextLevel(profile.global_level);
  const prevXp = (profile.global_level - 1) * (profile.global_level - 1) * 100;
  const pct = Math.min(
    100,
    Math.max(6, ((profile.global_xp - prevXp) / Math.max(1, nextXp - prevXp)) * 100)
  );

  return (
    <div
      className="bp-modal-wrap fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="bp-modal w-full max-w-2xl arcade-glass rounded-3xl overflow-hidden max-h-[calc(100dvh-1rem)] sm:max-h-[90dvh] flex flex-col border border-violet-400/30 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* TOPO DO CARTAO */}
        <div className="bp-modal-head px-5 py-3.5 bg-gradient-to-r from-violet-950/75 via-indigo-950/60 to-transparent border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            {editingNick && canEditNick ? (
              <form onSubmit={handleSaveNick} className="flex items-center gap-2 flex-wrap">
                <input
                  value={nickVal}
                  onChange={(e) => setNickVal(e.target.value)}
                  maxLength={20}
                  autoFocus
                  placeholder="Novo apelido..."
                  className="px-3 py-1.5 rounded-xl bg-black/55 border border-violet-400/70 text-sm font-bold w-44 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingNick}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Salvar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingNick(false);
                    setNickVal(profile.username);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-300 text-xs font-bold"
                >
                  Cancelar
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-xl font-black tracking-tight truncate">{profile.username}</h3>
                <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-400 text-zinc-950 shadow">
                  LV {profile.global_level}
                </span>
                {canEditNick && (
                  <button
                    type="button"
                    onClick={() => setEditingNick(true)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-violet-600/50 border border-white/10 text-[11px] font-bold text-zinc-200 flex items-center gap-1 transition"
                  >
                    <Pencil className="w-3 h-3" /> Alterar apelido
                  </button>
                )}
              </div>
            )}

            {/* Barra de XP Global */}
            <div className="mt-2 flex items-center gap-2.5">
              <div className="w-40 sm:w-52 h-2 rounded-full bg-black/50 border border-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[11px] text-zinc-300 font-bold">
                {profile.global_xp} / {nextXp} XP
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* CORPO DO CARTAO */}
        <div className="bp-modal-body game-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Coluna Esquerda: Avatar 3D + Resumo */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <AvatarPreviewCanvas
              config={profile.avatar_config}
              heightClass="bp-profile-avatar h-48 sm:h-56"
            />

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
                <div className="text-[10px] uppercase font-bold text-zinc-400 flex items-center justify-center gap-1">
                  <Crown className="w-3 h-3 text-amber-400" /> Vitórias
                </div>
                <div className="text-lg font-black text-amber-300 mt-0.5">{totalWins}</div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
                <div className="text-[10px] uppercase font-bold text-zinc-400 flex items-center justify-center gap-1">
                  <Gamepad2 className="w-3 h-3 text-violet-400" /> Rodadas
                </div>
                <div className="text-lg font-black text-violet-200 mt-0.5">{totalPlayed}</div>
              </div>
            </div>

            {!isMe && (
              <div className="flex gap-2">
                {friendState === 'none' && (
                  <button
                    onClick={handleAddFriend}
                    className="flex-1 py-2.5 rounded-xl arcade-btn-violet text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> + Amigo
                  </button>
                )}
                {friendState === 'pending' && (
                  <div className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-zinc-300 text-xs font-bold text-center">
                    Pendente
                  </div>
                )}
                {friendState === 'accepted' && (
                  <div className="flex-1 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold text-center">
                    Amigos
                  </div>
                )}
                {onOpenDM && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenDM(profile);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-sky-300" /> Privado
                  </button>
                )}
              </div>
            )}

            {actionMsg && (
              <p className="text-[11px] text-center text-emerald-300 font-semibold">{actionMsg}</p>
            )}
          </div>

          {/* Coluna Direita: Badges por Minigame */}
          <div className="md:col-span-7 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-300">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                Badges de Jogos
              </div>
              <span className="text-[10px] text-zinc-500 font-semibold">
                {sortedGames.length} jogos
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {sortedGames.map((mg, idx) => {
                const st = statByGame.get(mg.id);
                const xp = st?.xp ?? 0;
                const played = (st?.games_played ?? 0) > 0;
                const prog = badgeProgress(xp);
                const lv = prog.level;
                const wins = st?.wins ?? 0;
                const tier = getBadgeTier(lv);
                const isBest = idx === 0 && played && lv > 1;
                return (
                  <div
                    key={mg.id}
                    className={`rounded-2xl border p-2.5 flex flex-col items-center gap-1 text-center ${
                      isBest
                        ? 'border-amber-400/80 bg-amber-500/15 shadow-[0_0_18px_rgba(245,197,66,0.25)]'
                        : `${tier.borderClass} ${tier.bgClass}`
                    } ${played ? '' : 'opacity-70'}`}
                  >
                    <BadgeMedal minigameId={mg.id} tier={tier} size={52} dimmed={!played} />
                    <div className="text-[11px] font-bold text-zinc-100 leading-tight flex items-center gap-1 justify-center">
                      {isBest && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                      <span>{mg.name}</span>
                    </div>
                    <div className={`text-[11px] font-black ${tier.textClass}`}>
                      {tier.emblem} {tier.display}
                    </div>
                    <div className="text-[9px] text-zinc-400 uppercase">
                      {played ? `${wins} vitória${wins === 1 ? '' : 's'} • ${st?.games_played ?? 0} partidas` : 'Ainda não jogou'}
                    </div>
                    <div className="w-full">
                      <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.max(played ? 4 : 0, prog.pct)}%`, background: `linear-gradient(90deg, ${tier.colorDark}, ${tier.colorLight})` }}
                        />
                      </div>
                      <div className="text-[8px] text-zinc-500 mt-0.5">
                        {prog.maxed ? 'Nível máximo! 👑' : `${xp} / ${prog.nextLevelXp} XP pro próximo nível`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
