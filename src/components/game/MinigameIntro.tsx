'use client';

import React, { useEffect, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { MinigameTutorial } from '@/lib/minigameTutorials';
import { BotSimulation } from './BotSimulation';

export const TUTORIAL_MS = 10000;
export const COUNTDOWN_STEP_MS = 750;
export const GO_MS = 650;

export type IntroPhase = 'tutorial' | 'countdown' | 'go';

/**
 * Cutscene de abertura do minigame: simulacao de bots jogando por 10s
 * (fecha sozinha, sem paragrafo de texto: a ceninha mostra como joga) e
 * depois a contagem 3... 2... 1... GO!!!!
 * O jogo de verdade so e montado pelo MinigameHost depois do GO, entao
 * timer, spawns, inputs e sincronizacao nao comecam antes da hora e todos
 * os jogadores largam juntos (todos recebem o mesmo gatilho de inicio do
 * lobby e esperam o mesmo tempo).
 */
export function MinigameIntro({
  minigameId,
  tutorial,
  phase,
  countdown,
}: {
  minigameId: string;
  tutorial: MinigameTutorial;
  phase: IntroPhase;
  countdown: number;
}) {
  // Mesmo criterio do resto do jogo para detectar celular.
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouch(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsTouch(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const controls = isTouch ? tutorial.mobileControls : tutorial.pcControls;

  return (
    <div className="bp-intro relative w-full rounded-2xl overflow-hidden border border-violet-500/40 bg-[#0b0918] select-none flex items-center justify-center">
      <style>{`
        @keyframes pp-intro-pop { 0% { transform: scale(2.4); opacity: 0; } 35% { transform: scale(1); opacity: 1; } 80% { transform: scale(0.94); opacity: 1; } 100% { transform: scale(0.9); opacity: 0.85; } }
        @keyframes pp-intro-go { 0% { transform: scale(0.4) rotate(-6deg); opacity: 0; } 45% { transform: scale(1.25) rotate(2deg); opacity: 1; } 100% { transform: scale(1) rotate(0deg); opacity: 1; } }
        @keyframes pp-intro-progress { from { width: 100%; } to { width: 0%; } }
        @keyframes pp-intro-rise { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes pp-intro-glow { 0%,100% { opacity: 0.35; } 50% { opacity: 0.75; } }
      `}</style>

      {/* Brilho de fundo arcade */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 38%, rgba(139,92,246,0.45), transparent 70%), radial-gradient(ellipse 50% 35% at 50% 90%, rgba(245,158,11,0.22), transparent 70%)',
          animation: 'pp-intro-glow 2.4s ease-in-out infinite',
        }}
      />

      {phase === 'tutorial' && (
        <div
          className="bp-intro-pad relative z-10 flex flex-col items-center w-full h-full min-h-0 px-3 py-3 sm:px-5 sm:py-4"
          style={{ animation: 'pp-intro-rise 0.45s ease-out both' }}
        >
          <h2 className="bp-intro-title shrink-0 text-xl sm:text-3xl font-black tracking-tight text-white uppercase text-center leading-tight">
            {tutorial.emoji} {tutorial.name}
          </h2>
          <div className="bp-intro-sub shrink-0 text-[11px] sm:text-xs font-black uppercase tracking-[0.25em] text-violet-300">
            Olha os bots jogando
          </div>

          {/* Simulacao dos bots demonstrando a mecanica */}
          <div className="bp-intro-stage flex-1 w-full min-h-0 min-w-0 mt-2 rounded-2xl overflow-hidden border border-violet-400/35 shadow-[0_18px_50px_rgba(76,29,149,0.55)]">
            <BotSimulation minigameId={minigameId} />
          </div>

          {/* Controles do aparelho, linha curta */}
          <div className="bp-intro-controls shrink-0 mt-2.5 flex items-center justify-center gap-1.5 text-center text-[12px] sm:text-sm font-bold text-white leading-snug">
            {isTouch ? (
              <Smartphone className="w-4 h-4 shrink-0 text-amber-300" />
            ) : (
              <Monitor className="w-4 h-4 shrink-0 text-amber-300" />
            )}
            <span>{controls.join('  •  ')}</span>
          </div>

          {/* Barra dos 10 segundos */}
          <div className="bp-intro-progress shrink-0 mt-2.5 w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-amber-400"
              style={{ animation: `pp-intro-progress ${TUTORIAL_MS}ms linear both` }}
            />
          </div>
        </div>
      )}

      {phase === 'countdown' && (
        <div className="relative z-10 flex flex-col items-center">
          <div className="text-sm font-black uppercase tracking-[0.3em] text-violet-300">
            {tutorial.name}
          </div>
          <div
            key={countdown}
            className="bp-countdown-num text-[9rem] sm:text-[12rem] leading-none font-black text-white drop-shadow-[0_0_45px_rgba(139,92,246,0.9)]"
            style={{ animation: `pp-intro-pop ${COUNTDOWN_STEP_MS}ms ease-out both` }}
          >
            {countdown}
          </div>
        </div>
      )}

      {phase === 'go' && (
        <div
          className="bp-go-num relative z-10 text-7xl sm:text-9xl font-black tracking-tight text-amber-300 drop-shadow-[0_0_50px_rgba(245,158,11,0.85)]"
          style={{ animation: `pp-intro-go ${GO_MS}ms ease-out both` }}
        >
          GO!!!!
        </div>
      )}
    </div>
  );
}
