'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, Flame, Play, Timer } from 'lucide-react';
import { Lobby, LobbyParticipant, LobbyVote, Minigame, MinigameStat } from '@/types/database';
import { getBadgeTier } from '@/lib/levels';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';

interface VotePhaseProps {
  lobby: Lobby;
  participants: LobbyParticipant[];
  minigames: Minigame[];
  allStats: MinigameStat[];
  votes: LobbyVote[];
  currentUserId: string;
  isHost: boolean;
  onCastVote: (minigameId: string) => void;
  onLockVote: () => void;
  onBeginGame: () => void;
  onQuickEmote: (itemId: string) => void;
}

export function VotePhase({
  lobby,
  participants,
  minigames,
  allStats,
  votes,
  currentUserId,
  isHost,
  onCastVote,
  onLockVote,
  onBeginGame,
  onQuickEmote,
}: VotePhaseProps) {
  const [countdown, setCountdown] = useState(lobby.status === 'voting' ? 15 : 6);
  const activePlayers = participants.filter((p) => p.role === 'active');

  useEffect(() => {
    setCountdown(lobby.status === 'voting' ? 15 : 6);
  }, [lobby.status, lobby.current_round]);

  useEffect(() => {
    const iv = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(iv);
          if (isHost) {
            if (lobby.status === 'voting') onLockVote();
            else if (lobby.status === 'intro') onBeginGame();
          }
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby.status, lobby.current_round, isHost]);

  const getPlayerLevel = (userId: string, mgId: string) =>
    allStats.find((s) => s.user_id === userId && s.minigame_id === mgId)?.level ?? 1;

  const myVote = votes.find(
    (v) => v.user_id === currentUserId && v.round_number === lobby.current_round
  )?.minigame_id;

  const canVote = participants.find((p) => p.user_id === currentUserId)?.role === 'active';

  // FASE VOTACAO (2x2 COMPACTO)
  if (lobby.status === 'voting') {
    const options = lobby.current_vote_options
      .map((id) => minigames.find((m) => m.id === id))
      .filter(Boolean) as Minigame[];

    return (
      <div className="h-full flex flex-col gap-3 overflow-y-auto thin-scroll p-1">
        <div className="arcade-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-violet-300">
              Rodada {lobby.current_round}/{lobby.total_rounds}
            </span>
            <h2 className="text-base sm:text-lg font-black leading-tight">
              Escolha o Próximo Jogo
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3 py-1 rounded-full bg-red-500/15 border border-red-400/40 font-mono font-black text-sm text-amber-300 flex items-center gap-1.5">
              <Timer className="w-4 h-4 text-red-400" /> {countdown}s
            </div>
            {isHost && (
              <button
                onClick={onLockVote}
                className="px-3 py-1.5 rounded-xl arcade-btn-violet text-xs font-black"
              >
                Travou
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
          {options.map((mg) => {
            const voteCount = votes.filter(
              (v) => v.round_number === lobby.current_round && v.minigame_id === mg.id
            ).length;
            const selected = myVote === mg.id;

            const ranked = [...activePlayers].sort(
              (a, b) => getPlayerLevel(b.user_id, mg.id) - getPlayerLevel(a.user_id, mg.id)
            );
            const topLv = ranked.length > 0 ? getPlayerLevel(ranked[0].user_id, mg.id) : 1;

            return (
              <button
                key={mg.id}
                disabled={!canVote}
                onClick={() => onCastVote(mg.id)}
                className={`text-left p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 ${
                  selected
                    ? 'arcade-glass border-violet-400 ring-2 ring-violet-500/40'
                    : 'arcade-glass border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-sm sm:text-base">{mg.name}</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-black/50 border border-white/15 font-black flex items-center gap-1">
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />}
                      {voteCount}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">{mg.description}</p>
                </div>

                {/* Badges de todos na sala (com coroa no Chefe do jogo) */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                  {ranked.map((p, i) => {
                    const lv = getPlayerLevel(p.user_id, mg.id);
                    const tier = getBadgeTier(lv);
                    const isBoss = i === 0 && lv > 1 && lv >= topLv;
                    return (
                      <span
                        key={p.user_id}
                        className={`text-[10px] px-2 py-0.5 rounded-lg border font-bold flex items-center gap-1 ${
                          isBoss
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : `${tier.borderClass} ${tier.bgClass} ${tier.textClass}`
                        }`}
                      >
                        {isBoss && <Crown className="w-3 h-3 text-amber-400" />}
                        {p.profile?.username}: {lv}
                      </span>
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // FASE PROVOCACAO (VS + BADGES EM DESTAQUE)
  const chosen = minigames.find((m) => m.id === lobby.current_minigame_id);
  const sortedByBadge = [...activePlayers].sort(
    (a, b) =>
      getPlayerLevel(b.user_id, lobby.current_minigame_id || '') -
      getPlayerLevel(a.user_id, lobby.current_minigame_id || '')
  );

  return (
    <div className="arcade-glass rounded-2xl p-4 h-full flex flex-col justify-between gap-3 overflow-y-auto thin-scroll">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] uppercase text-amber-400 font-black flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" /> Rodada {lobby.current_round}/{lobby.total_rounds}
          </span>
          <h2 className="text-xl font-black">{chosen?.name || 'Minigame'}</h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-black/50 border border-white/15 font-mono text-xs font-black text-amber-300">
            {countdown}s
          </span>
          {isHost && (
            <button
              onClick={onBeginGame}
              className="px-3.5 py-1.5 rounded-xl arcade-btn-emerald text-xs font-black flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5" /> Jogar Já
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {sortedByBadge.map((p, idx) => {
          const lv = getPlayerLevel(p.user_id, lobby.current_minigame_id || '');
          const tier = getBadgeTier(lv);
          return (
            <div
              key={p.user_id}
              className={`rounded-2xl border p-2 text-center ${
                idx === 0
                  ? 'border-amber-400 bg-amber-500/10'
                  : `${tier.borderClass} ${tier.bgClass}`
              }`}
            >
              <AvatarPreviewCanvas
                config={p.profile?.avatar_config}
                heightClass="h-24"
                interactive={false}
              />
              <div className="mt-1.5 font-black text-xs truncate flex items-center justify-center gap-1">
                {idx === 0 && activePlayers.length > 1 && (
                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
                {p.profile?.username}
              </div>
              <div className={`text-sm font-black ${tier.textClass}`}>Lv. {lv}</div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-center gap-2">
        <button
          onClick={() => onQuickEmote('emote_gg')}
          className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
        >
          Mandar GG
        </button>
      </div>
    </div>
  );
}
