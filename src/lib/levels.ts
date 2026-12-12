export function calcLevel(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(xp, 0) / 100)) + 1;
}

export function xpForNextLevel(level: number): number {
  return level * level * 100;
}

export function getBadgeTier(level: number): {
  label: string;
  borderClass: string;
  bgClass: string;
  textClass: string;
} {
  if (level >= 20) {
    return {
      label: 'Lenda',
      borderClass: 'border-red-500',
      bgClass: 'bg-red-950/70',
      textClass: 'text-red-300',
    };
  }
  if (level >= 15) {
    return {
      label: 'Mestre',
      borderClass: 'border-purple-400',
      bgClass: 'bg-purple-950/70',
      textClass: 'text-purple-200',
    };
  }
  if (level >= 10) {
    return {
      label: 'Ouro',
      borderClass: 'border-amber-400',
      bgClass: 'bg-amber-950/60',
      textClass: 'text-amber-300',
    };
  }
  if (level >= 5) {
    return {
      label: 'Prata',
      borderClass: 'border-slate-300',
      bgClass: 'bg-slate-800/80',
      textClass: 'text-slate-200',
    };
  }
  return {
    label: 'Bronze',
    borderClass: 'border-amber-700',
    bgClass: 'bg-zinc-900/80',
    textClass: 'text-amber-500',
  };
}
