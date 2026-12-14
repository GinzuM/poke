import { AvatarConfig } from '@/types/database';

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: '#f5cba7',
  hair: 'hair_default',
  outfit: 'outfit_default',
  accessory: 'acc_none',
  mood: 'mood_happy',
};

export const PREVIEW_BUDDY_AVATAR: AvatarConfig = {
  skin: '#e0ac69',
  hair: 'hair_bun',
  outfit: 'outfit_cyber',
  accessory: 'acc_halo',
  mood: 'mood_happy',
};

export const SKIN_PALETTE = [
  { name: 'Claro', hex: '#f8d9c0' },
  { name: 'Pêssego', hex: '#f1c29b' },
  { name: 'Dourado', hex: '#d9a066' },
  { name: 'Canela', hex: '#b37449' },
  { name: 'Escuro', hex: '#6e4228' },
  { name: 'Lavanda', hex: '#b6a4f0' },
];

export const OUTFIT_COLORS: Record<
  string,
  { primary: string; secondary: string; trim: string; pants: string; shoe: string }
> = {
  outfit_default: {
    primary: '#3b82f6',
    secondary: '#1d4ed8',
    trim: '#93c5fd',
    pants: '#1e293b',
    shoe: '#dc2626',
  },
  outfit_hoodie: {
    primary: '#7c3aed',
    secondary: '#4c1d95',
    trim: '#c4b5fd',
    pants: '#18181b',
    shoe: '#ef4444',
  },
  outfit_cyber: {
    primary: '#164e63',
    secondary: '#0f172a',
    trim: '#22d3ee',
    pants: '#09090b',
    shoe: '#06b6d4',
  },
  outfit_suit: {
    primary: '#1f2937',
    secondary: '#f8fafc',
    trim: '#ef4444',
    pants: '#111827',
    shoe: '#18181b',
  },
  outfit_crimson: {
    primary: '#b91c1c',
    secondary: '#27272a',
    trim: '#f59e0b',
    pants: '#18181b',
    shoe: '#7f1d1d',
  },
};

export const HAIR_COLORS: Record<string, string> = {
  hair_default: '#27272a',
  hair_spiky: '#312e81',
  hair_bob: '#581c87',
  hair_mohawk: '#dc2626',
  hair_bun: '#9a3412',
};

export const POKE_LABELS: Record<string, string> = {
  poke_wave: 'acenou para',
  poke_hug: 'abraçou',
  poke_bonk: 'deu um cascudo em',
  poke_kick: 'mandou uma voadora em',
  emote_gg: 'mandou um GG!',
  emote_dance: 'começou a dançar!',
  emote_taunt: 'provocou a sala!',
};

export const PEDESTAL_COLORS = [
  '#8b5cf6',
  '#38bdf8',
  '#f43f5e',
  '#10b981',
  '#f59e0b',
  '#ec4899',
];
