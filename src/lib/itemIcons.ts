// Icones (emoji) dos itens do catalogo, usados na loja e no editor.
// Item sem icone proprio cai no icone da categoria.
export const CATEGORY_ICON: Record<string, string> = {
  hair: '💇',
  hair_color: '🎨',
  top: '👕',
  bottom: '👖',
  shoes: '👟',
  clothes_color: '🎨',
  variant: '🎨',
  accessory: '✨',
  mood: '😊',
  emote: '🎭',
  poke: '🤝',
  group_emote: '👥',
  outfit: '👔',
};

export const CATEGORY_LABEL: Record<string, string> = {
  hair: 'Cabelo',
  hair_color: 'Cor do cabelo',
  top: 'Superior',
  bottom: 'Inferior',
  shoes: 'Sapatos',
  clothes_color: 'Cor da peça',
  variant: 'Variação de cor',
  accessory: 'Acessório',
  mood: 'Humor',
  emote: 'Individual',
  poke: 'Em dupla',
  group_emote: 'Em grupo (2+)',
  outfit: 'Conjunto',
};

const ITEM_ICON: Record<string, string> = {
  // Cabelos
  hair_default: '💇', hair_side_part: '🧑', hair_buzz: '🪒', hair_bob: '👩',
  hair_spiky: '⚡', hair_mohawk: '🦔', hair_bun: '🍡', hair_curly: '🌀',
  hair_long: '🌊', hair_wavy: '〰️', hair_twin_tails: '🎀', hair_ponytail: '🐴',
  hair_braids: '🪢', hair_space_buns: '👾', hair_afro: '🌑', hair_emo: '🖤',
  hair_cap: '🧢', hair_bald: '🥚',
  // Superiores
  top_tshirt: '👕', top_tank: '🎽', top_polo: '👔', top_hoodie: '🧥',
  top_hoodie_dark: '🦇', top_denim: '🧵', top_bomber: '✈️', top_flannel: '🪓',
  top_dress: '🎀', top_overalls: '🔩', top_sport: '7️⃣', top_sweater: '🧶',
  top_pajama: '🌙', top_cyber: '🤖', top_suit: '💼', top_crimson: '👑',
  top_astronaut: '🚀', top_kimono: '👘',
  // Inferiores
  bottom_jeans: '👖', bottom_shorts: '🩳', bottom_skirt: '👗',
  bottom_sweatpants: '🏃', bottom_cargo: '🎒', bottom_cargo_shorts: '🪖',
  bottom_sport_shorts: '⚡', bottom_pleated_skirt: '🌸', bottom_dress_skirt: '💃',
  bottom_cyber_pants: '🦿', bottom_suit_pants: '💼', bottom_crimson_pants: '⚔️',
  bottom_astro_pants: '🛰️',
  // Sapatos
  shoe_sneakers: '👟', shoe_flip_flops: '🩴', shoe_barefoot: '🦶',
  shoe_high_tops: '🥾', shoe_boots: '👢', shoe_sandals: '👡',
  shoe_dress: '👞', shoe_slippers: '🐰', shoe_roller: '🛼',
  // Acessorios
  acc_none: '🚫', acc_glasses: '👓', acc_flower: '🌸', acc_headphones: '🎧',
  acc_sunglasses: '🕶️', acc_crown: '👑', acc_halo: '😇', acc_cat_ears: '🐱',
  acc_horns: '😈', acc_party_hat: '🥳', acc_bow: '🎀', acc_star_clip: '⭐',
  acc_beanie: '🧶', acc_wizard_hat: '🧙', acc_antenna: '👽', acc_scarf: '🧣',
  acc_backpack: '🎒', acc_wings: '🪽',
  // Humores
  mood_happy: '😊', mood_cool: '😎', mood_hype: '🤩', mood_angry: '😤',
  mood_love: '😍', mood_sleepy: '😴', mood_zombie: '🧟', mood_robot: '🤖',
  mood_shy: '🥺', mood_evil: '😈', mood_party: '🥳', mood_zen: '🧘',
  mood_dizzy: '😵‍💫',
  // Emotes solo
  emote_wave: '👋', emote_jump: '🦘', emote_gg: '🏆', emote_dance: '💃',
  emote_spin: '🌀', emote_celebrate: '🎉', emote_laugh: '😂', emote_cry: '😭',
  emote_heart: '❤️', emote_bye: '👋', emote_taunt: '😏',
  // Pokes 2P
  poke_wave: '👋', poke_hug: '🤗', poke_highfive: '🖐️', poke_fistbump: '👊',
  poke_push: '🫸', poke_bonk: '👆', poke_bonk_hammer: '🔨', poke_tickle: '🤭',
  poke_heart: '💖', poke_scare: '👻', poke_slap: '🖐️', poke_kiss: '😘',
  poke_kick: '🦵', poke_dance_duo: '👯', poke_duel: '⚔️',
  // Grupo 2+
  group_ola: '🌊', group_party: '🎊', group_bow: '🙇', group_spin_sync: '🌀',
  group_cheer: '📣', group_conga: '🚂', group_bonk: '🔨',
};

export function itemIcon(item: { id: string; category: string }): string {
  return ITEM_ICON[item.id] || CATEGORY_ICON[item.category] || '✨';
}
