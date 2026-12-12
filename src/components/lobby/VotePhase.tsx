'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Flame, Play, Timer } from 'lucide-react';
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

  const getPlayerLevel = (userId: string, mgId: string) => {
    return allStats.find((s) => s.user_id === userId && s.minigame_id === mgId)?.level ?? 1;
  };

  const myVote = votes.find(
    (v) => v.user_id === currentUserId && v.round_number === lobby.current_round
  )?.minigame_id;

  const myParticipant = participants.find((p) => p.user_id === currentUserId);
  const canVote = myParticipant?.role === 'active';

  // FASE DE VOTACAO (4 OPCOES + BADGES DE TODOS EM CADA JOGO)
  if (lobby.status === 'voting') {
    const options = lobby.current_vote_options
      .map((id) => minigames.find((m) => m.id === id))
      .filter(Boolean) as Minigame[];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-panel border border-brand-border rounded-xl p-3.5">
          <div>
            <div className="text-xs uppercase text-violet-400 font-bold">
              Rodada {lobby.current_round} de {lobby.total_rounds}
            </div>
            <h2 className="text-lg font-black">Vote no Próximo Minigame</h2>
            <p className="text-xs text-zinc-400">
              Confira as badges dos rivais antes de escolher onde quer encarar a disputa.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-brand-border font-mono font-bold text-amber-300 flex items-center gap-1.5">
              <Timer className="w-4 h-4" /> {countdown}s
            </div>
            {isHost && (
              <button
                onClick={onLockVote}
                className="px-3 py-1.5 rounded-lg bg-brand-accent hover:bg-violet-500 text-xs font-bold"
              >
                Encerrar Agora
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {options.map((mg) => {
            const voteCount = votes.filter(
              (v) => v.round_number === lobby.current_round && v.minigame_id === mg.id
            ).length;
            const selected = myVote === mg.id;

            return (
              <button
                key={mg.id}
                disabled={!canVote}
                onClick={() => onCastVote(mg.id)}
                className={`text-left p-4 rounded-xl border transition flex flex-col justify-between gap-3 ${
                  selected
                    ? 'border-brand-accent bg-violet-950/40 ring-1 ring-brand-accent'
                    : 'border-brand-border bg-brand-panel hover:border-zinc-500'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-base">{mg.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 font-semibold flex items-center gap-1">
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />}
                      {voteCount} voto(s)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">{mg.description}</p>
                </div>

                {/* BADGES DE TODOS OS JOGADORES NESTE JOGO ESPECIFICO */}
                <div className="pt-2 border-t border-zinc-800/80">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1.5">
                    Nível da sala neste jogo
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activePlayers.map((p) => {
                      const lv = getPlayerLevel(p.user_id, mg.id);
                      const tier = getBadgeTier(lv);
                      return (
                        <span
                          key={p.user_id}
                          className={`text-[11px] px-2 py-0.5 rounded-md border ${tier.borderClass} ${tier.bgClass} ${tier.textClass} font-semibold`}
                        >
                          {p.profile?.username || '...'}: Lv.{lv}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // FASE INTRO / PROVOCACAO COM BADGES EM DESTAQUE
  const chosen = minigames.find((m) => m.id === lobby.current_minigame_id);
  const sortedByBadge = [...activePlayers].sort(
    (a, b) =>
      getPlayerLevel(b.user_id, lobby.current_minigame_id || '') -
      getPlayerLevel(a.user_id, lobby.current_minigame_id || '')
  );

  return (
    <div className="bg-brand-panel border border-brand-accent/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs uppercase text-amber-400 font-bold flex items-center gap-1">
            <Flame className="w-4 h-4" /> Jogo Definido — Rodada {lobby.current_round}/{lobby.total_rounds}
          </span>
          <h2 className="text-2xl font-black mt-0.5">{chosen?.name || 'Minigame'}</h2>
          <p className="text-xs text-zinc-400">{chosen?.description}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-brand-border font-mono font-bold text-amber-300">
            Começa em {countdown}s
          </div>
          {isHost && (
            <button
              onClick={onBeginGame}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5" /> Iniciar Já
            </button>
          )}
        </div>
      </div>

      {/* CARTAO DE PROVOCACAO DOS JOGADORES */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {sortedByBadge.map((p, idx) => {
          const lv = getPlayerLevel(p.user_id, lobby.current_minigame_id || '');
          const tier = getBadgeTier(lv);
          return (
            <div
              key={p.user_id}
              className={`rounded-xl border p-2.5 text-center ${tier.borderClass} ${tier.bgClass}`}
            >
              <AvatarPreviewCanvas
                config={p.profile?.avatar_config}
                heightClass="h-28"
                interactive={false}
              />
              <div className="mt-2 font-bold text-sm truncate">
                {idx === 0 && activePlayers.length > 1 ? '★ ' : ''}
                {p.profile?.username}
              </div>
              <div className={`text-sm font-black ${tier.textClass}`}>
                {chosen?.name}: Lv. {lv}
              </div>
              <div className="text-[10px] text-zinc-400">Badge {tier.label}</div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-center gap-2 pt-1">
        <button
          onClick={() => onQuickEmote('emote_gg')}
          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold"
        >
          Mandar GG
        </button>
      </div>
    </div>
  );
}
