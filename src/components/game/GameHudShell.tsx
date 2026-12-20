'use client';

import React, { useEffect, useState } from 'react';
import { Monitor, Smartphone, Timer } from 'lucide-react';
import { LobbyParticipant } from '@/types/database';
import { PEDESTAL_COLORS } from '@/lib/catalog';
import { TouchControls } from './TouchControls';

export interface ScoreBadgeEntry {
  userId: string;
  name: string;
  value: string | number;
  eliminated?: boolean;
  highlight?: boolean;
}

interface GameHudShellProps {
  timeLeft: number;
  scores: ScoreBadgeEntry[];
  isSpectator: boolean;
  pcHint: string;
  bannerText?: string | null;
  bannerTone?: 'violet' | 'emerald' | 'red' | 'amber' | 'sky';
  showTouchControls?: boolean;
  showJoystick?: boolean;
  showActionA?: boolean;
  actionALabel?: string;
  showActionB?: boolean;
  actionBLabel?: string;
  children: React.ReactNode;
  overlayExtra?: React.ReactNode;
}

const BANNER_COLORS = {
  violet: 'bg-violet-950/90 border-violet-400 text-violet-100',
  emerald: 'bg-emerald-950/90 border-emerald-400 text-emerald-100',
  red: 'bg-red-950/90 border-red-400 text-red-100',
  amber: 'bg-amber-950/90 border-amber-400 text-amber-100',
  sky: 'bg-sky-950/90 border-sky-400 text-sky-100',
};

export function GameHudShell({
  timeLeft,
  scores,
  isSpectator,
  pcHint,
  bannerText = null,
  bannerTone = 'violet',
  showTouchControls = true,
  showJoystick = true,
  showActionA = true,
  actionALabel = 'Ação',
  showActionB = false,
  actionBLabel = 'Dash',
  children,
  overlayExtra,
}: GameHudShellProps) {
  const [touchOn, setTouchOn] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setTouchOn(window.matchMedia('(pointer: coarse)').matches);
    }
  }, []);

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden border border-violet-500/25 bg-[#090914] select-none">
      {/* HUD SUPERIOR */}
      <div className="bp-hud-top absolute inset-x-2 sm:inset-x-3 z-20 flex items-start justify-between gap-2 pointer-events-none" style={{ top: 'max(0.625rem, env(safe-area-inset-top))' }}>
        {/* Placar compacta esquerda */}
        <div className="flex flex-col gap-1 max-w-[38%]">
          {scores.slice(0, 6).map((s, idx) => (
            <div
              key={s.userId}
              className={`bp-hud-score px-2.5 py-0.5 rounded-full bg-black/75 border text-[10px] sm:text-[11px] font-black flex items-center justify-between gap-2 ${
                s.eliminated
                  ? 'border-white/5 opacity-45 line-through'
                  : s.highlight
                  ? 'border-amber-400 bg-amber-950/60'
                  : 'border-white/10'
              }`}
              style={{
                borderLeftWidth: 3,
                borderLeftColor: PEDESTAL_COLORS[idx % PEDESTAL_COLORS.length],
              }}
            >
              <span className="truncate">{s.name}</span>
              <span className="text-amber-300 shrink-0">{s.value}</span>
            </div>
          ))}
        </div>

        {/* Cronometro + Banner central */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="bp-hud-pill px-3.5 py-1 rounded-full bg-black/80 border border-red-400/50 text-xs sm:text-sm font-black text-white flex items-center gap-1.5 shadow-lg">
            <Timer className="w-3.5 h-3.5 text-red-400" />
            {Math.max(0, Math.ceil(timeLeft))}s
          </div>

          {bannerText && (
            <div
              className={`bp-hud-pill px-3.5 py-1 rounded-full border text-xs sm:text-sm font-black uppercase tracking-wide shadow-xl text-center ${BANNER_COLORS[bannerTone]}`}
            >
              {bannerText}
            </div>
          )}
        </div>

        {/* Toggle PC / Touch direita */}
        {showTouchControls ? (
          <div className="pointer-events-auto flex rounded-full bg-black/75 border border-white/15 p-0.5 text-[10px] font-black">
            <button
              type="button"
              onClick={() => setTouchOn(false)}
              className={`px-2 py-1 rounded-full flex items-center gap-1 ${
                !touchOn ? 'bg-violet-600 text-white' : 'text-zinc-400'
              }`}
            >
              <Monitor className="w-3 h-3" /> PC
            </button>
            <button
              type="button"
              onClick={() => setTouchOn(true)}
              className={`px-2 py-1 rounded-full flex items-center gap-1 ${
                touchOn ? 'bg-violet-600 text-white' : 'text-zinc-400'
              }`}
            >
              <Smartphone className="w-3 h-3" /> Touch
            </button>
          </div>
        ) : (
          <div className="w-16" />
        )}
      </div>

      {isSpectator && (
        <div className="bp-hud-spectator absolute top-14 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-amber-950/90 border border-amber-400/60 text-[11px] font-bold text-amber-200 pointer-events-none">
          Assistindo — entra na próxima escolha de jogo
        </div>
      )}

      {/* CENA 3D / CONTEUDO */}
      <div className="w-full h-full" style={{ touchAction: 'none' }}>
        {children}
      </div>

      {overlayExtra}

      {/* Dica PC */}
      {(!touchOn || !showTouchControls) && !isSpectator && (
        <div className="absolute left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-10rem)] truncate px-3 py-1 rounded-full bg-black/70 border border-white/10 text-[10px] text-zinc-300 pointer-events-none" style={{ bottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}>
          {pcHint}
        </div>
      )}

      {/* Botoes flutuantes Mobile */}
      {showTouchControls && (
        <TouchControls
          visible={touchOn && !isSpectator}
          showJoystick={showJoystick}
          showActionA={showActionA}
          actionALabel={actionALabel}
          showActionB={showActionB}
          actionBLabel={actionBLabel}
        />
      )}
    </div>
  );
}

export function buildScoreList(
  participants: LobbyParticipant[],
  scores: Record<string, number>,
  eliminated?: Record<string, boolean>,
  formatter?: (val: number, uid: string) => string | number,
  highlightUid?: string | null
): ScoreBadgeEntry[] {
  return participants
    .filter((p) => p.role === 'active')
    .map((p) => {
      const val = scores[p.user_id] ?? 0;
      return {
        userId: p.user_id,
        name: p.profile?.username || '...',
        raw: val,
        value: formatter ? formatter(val, p.user_id) : Math.round(val),
        eliminated: Boolean(eliminated?.[p.user_id]),
        highlight: highlightUid === p.user_id,
      };
    })
    .sort((a, b) => Number(a.eliminated) - Number(b.eliminated) || b.raw - a.raw);
}
