/**
 * Niveis do BuddyPoke.
 *
 * NIVEL GLOBAL (perfil): formula antiga, espelhada no calc_level do
 * Supabase. NAO mudar sem migration, senao front e banco divergem.
 *
 * BADGE DE JOGO: 10 tiers x 10 niveis = nivel 1 a 100 por minigame.
 * O nivel da badge e calculado no front a partir do XP salvo em
 * user_minigame_stats.xp (a coluna level do banco continua na formula
 * antiga e nao e usada para badge), entao nao precisa de SQL para o
 * sistema novo funcionar. Ver supabase/migration_badges.sql (opcional,
 * so para manter a coluna level coerente no banco).
 *
 * Curva da badge: XP total para alcancar o nivel L (1..100):
 *   xp(L) = 40*(L-1) + 3.5*(L-1)^2
 * Uma rodada rende 25-95 XP de minigame (media ~60). Marcos:
 *   Bronze 10 (nv 10)  ~   644 XP  (~11 rodadas no jogo)
 *   Ouro 1    (nv 21)  ~ 2.200 XP  (~37 rodadas)
 *   Diamante 1(nv 71)  ~19.950 XP  (~330 rodadas)
 *   Heroi 10  (nv 100) ~38.264 XP  (~640 rodadas, topo de verdade)
 * Comeco rapido (primeiros niveis a cada 1-2 rodadas), fim bem dificil.
 */

export function calcLevel(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(xp, 0) / 100)) + 1;
}

export function xpForNextLevel(level: number): number {
  return level * level * 100;
}

// ---------------------------------------------------------------------------
// Badge de jogo: 10 tiers x 10 niveis
// ---------------------------------------------------------------------------

export const BADGE_MAX_LEVEL = 100;

/** XP total necessario para alcancar o nivel de badge L (1..100). */
export function badgeXpForLevel(level: number): number {
  const l = Math.min(BADGE_MAX_LEVEL, Math.max(1, Math.floor(level)));
  const n = l - 1;
  return Math.round(40 * n + 3.5 * n * n);
}

/** Nivel de badge (1..100) a partir do XP acumulado naquele jogo. */
export function calcBadgeLevel(xp: number): number {
  const x = Math.max(0, xp || 0);
  // Inversa de 3.5n^2 + 40n - x = 0
  const n = (-40 + Math.sqrt(1600 + 14 * x)) / 7;
  return Math.min(BADGE_MAX_LEVEL, Math.max(1, Math.floor(n) + 1));
}

/** Progresso dentro do nivel atual da badge, para a barrinha. */
export function badgeProgress(xp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number | null;
  pct: number;
  maxed: boolean;
} {
  const level = calcBadgeLevel(xp);
  const currentXp = badgeXpForLevel(level);
  if (level >= BADGE_MAX_LEVEL) {
    return { level, currentXp, nextLevelXp: null, pct: 100, maxed: true };
  }
  const nextLevelXp = badgeXpForLevel(level + 1);
  const pct = Math.min(
    100,
    Math.max(0, ((Math.max(0, xp) - currentXp) / Math.max(1, nextLevelXp - currentXp)) * 100)
  );
  return { level, currentXp, nextLevelXp, pct, maxed: false };
}

export interface BadgeTier {
  label: string;
  tierIndex: number;
  levelInTier: number;
  display: string;
  emblem: string;
  borderClass: string;
  bgClass: string;
  textClass: string;
  color: string;
  colorLight: string;
  colorDark: string;
  special: boolean;
  legendary: boolean;
}

const TIER_DEFS: Omit<BadgeTier, 'tierIndex' | 'levelInTier' | 'display'>[] = [
  { label: 'Bronze', emblem: '🥉', borderClass: 'border-amber-700/70', bgClass: 'bg-amber-950/50', textClass: 'text-amber-500', color: '#b87333', colorLight: '#e0a266', colorDark: '#6e3f16', special: false, legendary: false },
  { label: 'Prata', emblem: '🥈', borderClass: 'border-slate-300/70', bgClass: 'bg-slate-800/70', textClass: 'text-slate-200', color: '#c0c8d4', colorLight: '#f1f5f9', colorDark: '#64748b', special: false, legendary: false },
  { label: 'Ouro', emblem: '🥇', borderClass: 'border-amber-400/80', bgClass: 'bg-amber-950/60', textClass: 'text-amber-300', color: '#f5c542', colorLight: '#ffe9a3', colorDark: '#b8860b', special: false, legendary: false },
  { label: 'Esmeralda', emblem: '💚', borderClass: 'border-emerald-400/80', bgClass: 'bg-emerald-950/60', textClass: 'text-emerald-300', color: '#10b981', colorLight: '#6ee7b7', colorDark: '#065f46', special: false, legendary: false },
  { label: 'Safira', emblem: '💙', borderClass: 'border-sky-400/80', bgClass: 'bg-sky-950/60', textClass: 'text-sky-300', color: '#38bdf8', colorLight: '#bae6fd', colorDark: '#075985', special: false, legendary: false },
  { label: 'Rubi', emblem: '❤️', borderClass: 'border-rose-500/80', bgClass: 'bg-rose-950/60', textClass: 'text-rose-300', color: '#f43f5e', colorLight: '#fda4af', colorDark: '#881337', special: false, legendary: false },
  { label: 'Ametista', emblem: '💜', borderClass: 'border-violet-400/80', bgClass: 'bg-violet-950/60', textClass: 'text-violet-300', color: '#a855f7', colorLight: '#d8b4fe', colorDark: '#581c87', special: false, legendary: false },
  { label: 'Diamante', emblem: '💎', borderClass: 'border-cyan-200/90', bgClass: 'bg-cyan-950/60', textClass: 'text-cyan-200', color: '#67e8f9', colorLight: '#ecfeff', colorDark: '#0e7490', special: true, legendary: false },
  { label: 'Caçador', emblem: '🏹', borderClass: 'border-orange-400/90', bgClass: 'bg-orange-950/70', textClass: 'text-orange-300', color: '#fb923c', colorLight: '#fed7aa', colorDark: '#7c2d12', special: true, legendary: false },
  { label: 'Herói', emblem: '👑', borderClass: 'border-yellow-300', bgClass: 'bg-yellow-950/70', textClass: 'text-yellow-200', color: '#fde047', colorLight: '#fff7cc', colorDark: '#a16207', special: true, legendary: true },
];

export const BADGE_TIER_LABELS = TIER_DEFS.map((t) => t.label);

/**
 * Tier da badge para um nivel de jogo 1..100.
 * Nivel 1-10 Bronze, 11-20 Prata, ..., 91-100 Heroi.
 * Compativel com o uso antigo (label/borderClass/bgClass/textClass).
 */
export function getBadgeTier(level: number): BadgeTier {
  const lv = Math.min(BADGE_MAX_LEVEL, Math.max(1, Math.floor(level) || 1));
  const tierIndex = Math.floor((lv - 1) / 10);
  const levelInTier = ((lv - 1) % 10) + 1;
  const def = TIER_DEFS[tierIndex];
  return {
    ...def,
    tierIndex,
    levelInTier,
    display: `${def.label} ${levelInTier}`,
  };
}

/** Icone proprio de cada minigame, para o centro da medalha. */
export const MINIGAME_ICONS: Record<string, string> = {
  tiro_ao_alvo: '🎯',
  sumo_arena: '🤼',
  piso_quebradico: '🕳️',
  batata_quente: '💣',
  chao_cores: '🎨',
  barra_giratoria: '🌀',
  corrida_coroa: '👑',
  batatinha_frita: '🚦',
  corrida_obstaculos: '🏃',
  traco_continuo: '✏️',
  dominar_areas: '🗺️',
  tambor_ritmico: '🥁',
  tabuleiro_envenenado: '☠️',
  ponte_vidro: '🌉',
  mestre_mandou: '📣',
  chuva_blocos: '☄️',
};

export function minigameIcon(minigameId: string): string {
  return MINIGAME_ICONS[minigameId] || '🎮';
}
