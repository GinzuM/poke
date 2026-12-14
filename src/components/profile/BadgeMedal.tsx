'use client';

import React from 'react';
import { BadgeTier, minigameIcon } from '@/lib/levels';

/**
 * Medalha de um minigame: fita, disco com gradiente do tier, icone do
 * jogo no centro e o nivel dentro do tier (1-10) na base.
 * Diamante pra cima ganha brilho animado e aura; Heroi ganha coroa.
 */
export function BadgeMedal({
  minigameId,
  tier,
  size = 56,
  dimmed = false,
}: {
  minigameId: string;
  tier: BadgeTier;
  size?: number;
  dimmed?: boolean;
}) {
  const iconSize = Math.round(size * 0.42);
  return (
    <div
      className="relative shrink-0 flex flex-col items-center"
      style={{ width: size, opacity: dimmed ? 0.45 : 1, filter: dimmed ? 'grayscale(0.7)' : undefined }}
      aria-label={`Medalha ${tier.display}`}
    >
      {/* Fita */}
      <div className="flex -mb-1 z-0" aria-hidden>
        <span
          className="block"
          style={{
            width: size * 0.22,
            height: size * 0.3,
            background: `linear-gradient(180deg, ${tier.colorDark}, ${tier.color})`,
            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
            transform: 'rotate(14deg)',
            transformOrigin: 'top center',
          }}
        />
        <span
          className="block"
          style={{
            width: size * 0.22,
            height: size * 0.3,
            background: `linear-gradient(180deg, ${tier.color}, ${tier.colorDark})`,
            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
            transform: 'rotate(-14deg)',
            transformOrigin: 'top center',
          }}
        />
      </div>

      {/* Disco */}
      <div
        className={`relative z-10 rounded-full flex items-center justify-center overflow-hidden ${
          tier.special ? 'animate-pulse' : ''
        }`}
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 32% 28%, ${tier.colorLight}, ${tier.color} 55%, ${tier.colorDark} 100%)`,
          border: `${Math.max(2, size * 0.05)}px solid ${tier.colorLight}`,
          boxShadow: tier.legendary
            ? `0 0 ${size * 0.45}px ${tier.color}, inset 0 0 ${size * 0.25}px rgba(255,255,255,0.65)`
            : tier.special
              ? `0 0 ${size * 0.32}px ${tier.color}aa, inset 0 0 ${size * 0.2}px rgba(255,255,255,0.5)`
              : `0 2px 8px rgba(0,0,0,0.45), inset 0 0 ${size * 0.18}px rgba(255,255,255,0.35)`,
        }}
      >
        {/* Brilho diagonal */}
        <span
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.55) 48%, transparent 62%)',
          }}
        />
        <span style={{ fontSize: iconSize, lineHeight: 1 }} aria-hidden>
          {minigameIcon(minigameId)}
        </span>
        {tier.legendary && (
          <span
            className="absolute top-0 left-1/2 -translate-x-1/2"
            style={{ fontSize: size * 0.3, lineHeight: 1 }}
            aria-hidden
          >
            👑
          </span>
        )}
        {tier.special && !tier.legendary && (
          <span
            className="absolute top-0.5 right-1"
            style={{ fontSize: size * 0.26, lineHeight: 1 }}
            aria-hidden
          >
            ✨
          </span>
        )}
      </div>

      {/* Nivel dentro do tier */}
      <div
        className="relative z-20 -mt-2 px-1.5 rounded-full text-[10px] font-black leading-4 border"
        style={{
          background: tier.colorDark,
          borderColor: tier.colorLight,
          color: '#fff',
          minWidth: size * 0.42,
          textAlign: 'center',
        }}
      >
        {tier.levelInTier}
      </div>
    </div>
  );
}
