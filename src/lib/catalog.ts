import { AvatarConfig } from '@/types/database';

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: '#f5cba7',
  hair: 'hair_default',
  outfit: 'outfit_default',
  accessory: 'acc_none',
  mood: 'mood_happy',
};

export const SKIN_PALETTE = [
  { name: 'Claro', hex: '#fde2c8' },
  { name: 'Pêssego', hex: '#f5cba7' },
  { name: 'Dourado', hex: '#e0ac69' },
  { name: 'Canela', hex: '#b87648' },
  { name: 'Escuro', hex: '#6f4328' },
  { name: 'Fantasia', hex: '#b8a9f5' },
];

// Mapeamento local seguro (nunca confia em URLs vindas do banco)
export const OUTFIT_COLORS: Record<string, { primary: string; secondary: string; pants: string }> = {
  outfit_default: { primary: '#3b82f6', secondary: '#1d4ed8', pants: '#1e293b' },
  outfit_hoodie: { primary: '#6d28d9', secondary: '#18181b', pants: '#111827' },
  outfit_cyber: { primary: '#06b6d4', secondary: '#0f172a', pants: '#09090b' },
  outfit_suit: { primary: '#18181b', secondary: '#f8fafc', pants: '#09090b' },
  outfit_crimson: { primary: '#b91c1c', secondary: '#1f2937', pants: '#111111' },
};

export const HAIR_COLORS: Record<string, string> = {
  hair_default: '#27272a',
  hair_spiky: '#1e1b4b',
  hair_bob: '#4c1d95',
  hair_mohawk: '#dc2626',
  hair_bun: '#7c2d12',
};

export const POKE_LABELS: Record<string, string> = {
  poke_wave: 'acenou para',
  poke_hug: 'abraçou',
  poke_bonk: 'deu um cascudo em',
  poke_kick: 'mandou uma voadora em',
  emote_gg: 'mandou um GG!',
  emote_dance: 'começou a dançar!',
  emote_taunt: 'provocou a sala inteira!',
};
