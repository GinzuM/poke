'use client';

import React, { useEffect, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { MinigameTutorial } from '@/lib/minigameTutorials';

export const TUTORIAL_MS = 5000;
export const COUNTDOWN_STEP_MS = 750;
export const GO_MS = 650;

export type IntroPhase = 'tutorial' | 'countdown' | 'go';

/**
 * Cutscene de abertura do minigame: tutorial de 5s (fecha sozinho) e depois
 * a contagem 3... 2... 1... GO!!!!
 * O jogo de verdade so e montado pelo MinigameHost depois do GO, entao
 * timer, spawns, inputs e sincronizacao nao comecam antes da hora e todos
 * os jogadores largam juntos (todos recebem o mesmo gatilho de inicio do
 * lobby e esperam o mesmo tempo).
 */
export function MinigameIntro({
  tutorial,
  phase,
  countdown,
}: {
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
    <div className="relative w-full h-[68dvh] min-h-[380px] rounded-2xl overflow-hidden border border-violet-500/40 bg-[#0b0918] select-none flex items-center justify-center">
      <style>{`
        @keyframes pp-intro-float { 0%,100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-14px) rotate(4deg); } }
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
          className="relative z-10 flex flex-col items-center text-center px-5 py-4 max-w-md w-full"
          style={{ animation: 'pp-intro-rise 0.45s ease-out both' }}
        >
          <div
            className="text-6xl sm:text-7xl leading-none drop-shadow-[0_10px_24px_rgba(139,92,246,0.65)]"
            style={{ animation: 'pp-intro-float 1.6s ease-in-out infinite' }}
            aria-hidden
          >
            {tutorial.emoji}
          </div>

          <h2 className="mt-3 text-2xl sm:text-3xl font-black tracking-tight text-white uppercase">
            {tutorial.name}
          </h2>

          <p className="mt-2 text-sm sm:text-base text-zinc-200 leading-snug">
            {tutorial.objective}
          </p>

          <div className="mt-4 w-full rounded-2xl bg-black/55 border border-violet-400/35 px-4 py-3">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-amber-300">
              {isTouch ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
              {isTouch ? 'Controles no celular' : 'Controles no PC'}
            </div>
            <ul className="mt-2 space-y-1.5">
              {controls.map((c) => (
                <li key={c} className="text-sm font-bold text-white leading-snug">
                  {c}
                </li>
              ))}
            </ul>
          </div>

          {/* Barra dos 5 segundos */}
          <div className="mt-5 w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-amber-400"
              style={{ animation: `pp-intro-progress ${TUTORIAL_MS}ms linear both` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] font-bold text-zinc-400">
            Preparando a partida…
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
            className="text-[9rem] sm:text-[12rem] leading-none font-black text-white drop-shadow-[0_0_45px_rgba(139,92,246,0.9)]"
            style={{ animation: `pp-intro-pop ${COUNTDOWN_STEP_MS}ms ease-out both` }}
          >
            {countdown}
          </div>
        </div>
      )}

      {phase === 'go' && (
        <div
          className="relative z-10 text-7xl sm:text-9xl font-black tracking-tight text-amber-300 drop-shadow-[0_0_50px_rgba(245,158,11,0.85)]"
          style={{ animation: `pp-intro-go ${GO_MS}ms ease-out both` }}
        >
          GO!!!!
        </div>
      )}
    </div>
  );
}
