import { AvatarConfig, CatalogItem, NormalizedAvatarConfig } from '@/types/database';

export const DEFAULT_AVATAR: NormalizedAvatarConfig = {
  skin: '#ffc9a3',
  hair: 'hair_default',
  hairColor: 'color_black',
  top: 'top_tshirt',
  bottom: 'bottom_jeans',
  shoes: 'shoe_sneakers',
  topColor: 'dye_original',
  bottomColor: 'dye_original',
  shoesColor: 'dye_original',
  accessory: 'acc_none',
  mood: 'mood_happy',
};

export const PREVIEW_BUDDY_AVATAR: NormalizedAvatarConfig = {
  skin: '#f0b27a',
  hair: 'hair_twin_tails',
  hairColor: 'color_pink',
  top: 'top_bomber',
  bottom: 'bottom_pleated_skirt',
  shoes: 'shoe_high_tops',
  topColor: 'dye_pink',
  bottomColor: 'dye_original',
  shoesColor: 'dye_white',
  accessory: 'acc_bow',
  mood: 'mood_happy',
};

export const PREVIEW_BUDDY_2_AVATAR: NormalizedAvatarConfig = {
  skin: '#c47e4f',
  hair: 'hair_spiky',
  hairColor: 'color_blue',
  top: 'top_cyber',
  bottom: 'bottom_cyber_pants',
  shoes: 'shoe_roller',
  topColor: 'dye_original',
  bottomColor: 'dye_original',
  shoesColor: 'dye_purple',
  accessory: 'acc_sunglasses',
  mood: 'mood_cool',
};

export const SKIN_PALETTE = [
  { name: 'Claro', hex: '#ffe0bd' },
  { name: 'Pêssego', hex: '#ffc9a3' },
  { name: 'Dourado', hex: '#f0b27a' },
  { name: 'Canela', hex: '#c47e4f' },
  { name: 'Escuro', hex: '#8a5632' },
  { name: 'Lavanda', hex: '#c9b8f2' },
];

export const HAIR_COLOR_HEX: Record<string, string> = {
  color_black: '#2e2733',
  color_brown: '#6b4226',
  color_blonde: '#f2c94c',
  color_ginger: '#d95f33',
  color_orange: '#f28c28',
  color_pink: '#ff7eb6',
  color_blue: '#4a7dff',
  color_mint: '#3fd9a4',
  color_green: '#58b368',
  color_purple: '#8b5cf6',
  color_lilac: '#c4a8ff',
  color_white: '#f2f0f5',
};

// Variacoes de cor: cada peca (superior/inferior/sapatos) tem as SUAS
// variacoes, desbloqueadas uma a uma e baratinhas. Comprar o vermelho do
// Sueter Trico NAO libera vermelho para outra peca. dye_original = cor
// original da peca (gratis); preto e branco tambem sao gratis. Quem comprou
// uma cor dye_* no sistema antigo mantem um passe legado valido para
// qualquer peca, para ninguem perder o que ja pagou.
export const CLOTHES_DYE_HEX: Record<string, string> = {
  dye_original: '#e5e7eb',
  dye_black: '#2b2135',
  dye_white: '#f8fafc',
  dye_brown: '#8a5632',
  dye_red: '#dc2626',
  dye_orange: '#f28c28',
  dye_yellow: '#f2c94c',
  dye_green: '#58b368',
  dye_mint: '#3fd9a4',
  dye_blue: '#4a7dff',
  dye_purple: '#8b5cf6',
  dye_pink: '#ff7eb6',
  dye_gold: '#f2a93b',
};

const LEGACY_OUTFIT_MAP: Record<string, { top: string; bottom: string }> = {
  outfit_default: { top: 'top_tshirt', bottom: 'bottom_jeans' },
  outfit_hoodie: { top: 'top_hoodie_dark', bottom: 'bottom_sweatpants' },
  outfit_cyber: { top: 'top_cyber', bottom: 'bottom_cyber_pants' },
  outfit_suit: { top: 'top_suit', bottom: 'bottom_suit_pants' },
  outfit_crimson: { top: 'top_crimson', bottom: 'bottom_crimson_pants' },
};

export function normalizeAvatarConfig(cfg?: AvatarConfig | null): NormalizedAvatarConfig {
  if (!cfg) return { ...DEFAULT_AVATAR };
  const legacy = cfg.outfit ? LEGACY_OUTFIT_MAP[cfg.outfit] : undefined;
  return {
    skin: cfg.skin || DEFAULT_AVATAR.skin,
    hair: cfg.hair || DEFAULT_AVATAR.hair,
    hairColor: cfg.hairColor || DEFAULT_AVATAR.hairColor,
    top: cfg.top || legacy?.top || DEFAULT_AVATAR.top,
    bottom: cfg.bottom || legacy?.bottom || DEFAULT_AVATAR.bottom,
    shoes: cfg.shoes || DEFAULT_AVATAR.shoes,
    topColor: cfg.topColor || DEFAULT_AVATAR.topColor,
    bottomColor: cfg.bottomColor || DEFAULT_AVATAR.bottomColor,
    shoesColor: cfg.shoesColor || DEFAULT_AVATAR.shoesColor,
    accessory: cfg.accessory || DEFAULT_AVATAR.accessory,
    mood: cfg.mood || DEFAULT_AVATAR.mood,
  };
}

export const POKE_LABELS: Record<string, string> = {
  // Pokes 2P
  poke_wave: 'acenou para',
  poke_hug: 'abraçou',
  poke_highfive: 'mandou um Toca Aqui com',
  poke_fistbump: 'deu um soquinho em',
  poke_push: 'deu um empurrão em',
  poke_bonk: 'deu um cascudo em',
  poke_bonk_hammer: 'deu um BONK! de martelão em',
  poke_tickle: 'fez cócegas em',
  poke_heart: 'mandou um coração para',
  poke_scare: 'deu um susto em',
  poke_slap: 'deu um tapão clássico em',
  poke_kiss: 'mandou um beijinho para',
  poke_kick: 'mandou uma voadora em',
  poke_dance_duo: 'dançou em dupla com',
  poke_duel: 'duelou no ar com',
  // Emotes em Grupo (2+ / Sala toda)
  group_ola: 'puxou a Ola da Galera!',
  group_party: 'iniciou a Festa da Sala!',
  group_bow: 'chamou a Reverência em Grupo!',
  group_spin_sync: 'puxou Pirueta em Grupo!',
  group_cheer: 'levantou a Torcida Geral!',
  group_conga: 'puxou a Dança Coletiva!',
  group_bonk: 'soltou o BONK Coletivo nos escolhidos!',
  // Emotes Solo
  emote_wave: 'acenou para a sala!',
  emote_jump: 'deu um pulão!',
  emote_gg: 'mandou um GG!',
  emote_dance: 'começou a dançar!',
  emote_spin: 'deu uma pirueta!',
  emote_celebrate: 'está comemorando!',
  emote_laugh: 'caiu na gargalhada!',
  emote_cry: 'começou a chorar!',
  emote_heart: 'mandou muito amor!',
  emote_bye: 'deu tchauzinho!',
  emote_taunt: 'provocou a sala inteira!',
};

export function isGroupEmoteId(itemId: string): boolean {
  return itemId.startsWith('group_');
}

export const PEDESTAL_COLORS = [
  '#8b5cf6',
  '#38bdf8',
  '#f43f5e',
  '#10b981',
  '#f59e0b',
  '#ec4899',
];

/** Ordem fixa das variacoes na paleta da peca. */
export const PIECE_COLOR_ORDER = [
  'dye_original', 'dye_black', 'dye_white', 'dye_brown', 'dye_red',
  'dye_orange', 'dye_yellow', 'dye_green', 'dye_blue', 'dye_mint',
  'dye_pink', 'dye_purple', 'dye_gold',
];

/**
 * Preco de cada variacao (peca x cor), bem mais barato que a cor solta antiga:
 * original/preto/branco gratis, cores comuns 15, vibrantes 20, dourado 30.
 * Espelhado em supabase/migration_variacoes.sql.
 */
export const VARIATION_PRICE: Record<string, number> = {
  dye_original: 0,
  dye_black: 0,
  dye_white: 0,
  dye_brown: 15,
  dye_red: 15,
  dye_orange: 15,
  dye_yellow: 15,
  dye_green: 15,
  dye_blue: 15,
  dye_mint: 20,
  dye_pink: 20,
  dye_purple: 20,
  dye_gold: 30,
};

/** Id deterministico da variacao de uma peca numa cor. */
export function variantId(pieceId: string, colorId: string): string {
  return `var_${pieceId}_${colorId}`;
}

/**
 * A variacao (peca, cor) esta desbloqueada? Sim se a cor e gratis, se o
 * jogador possui a variacao daquela peca, ou se possui a cor dye_* antiga
 * (passe legado, vale para qualquer peca).
 */
export function isPieceColorUnlocked(
  pieceId: string,
  color: CatalogItem,
  ownedIds: Set<string>
): boolean {
  return (
    color.is_default ||
    ownedIds.has(color.id) ||
    ownedIds.has(variantId(pieceId, color.id))
  );
}

/**
 * Item compravel da variacao (peca, cor): usa o item 'variant' do catalogo
 * quando ele ja existe no banco; antes da migration, monta um equivalente
 * com o mesmo id/preco para a paleta ja mostrar o valor certinho.
 */
export function variationItem(
  piece: CatalogItem,
  color: CatalogItem,
  catalogById: Map<string, CatalogItem>
): CatalogItem {
  const id = variantId(piece.id, color.id);
  return (
    catalogById.get(id) ?? {
      id,
      category: 'variant',
      name: `${piece.name} — ${color.name}`,
      description: `Variação ${color.name.toLowerCase()} só do ${piece.name}.`,
      price_coins: VARIATION_PRICE[color.id] ?? 15,
      is_default: (VARIATION_PRICE[color.id] ?? 15) === 0,
    }
  );
}
