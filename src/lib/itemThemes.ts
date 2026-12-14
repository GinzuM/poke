import { CatalogItem } from '@/types/database';

/**
 * Temas/coleções dos itens — organização visual da loja e do editor.
 *
 * COMO ADICIONAR UM TEMA NOVO (ex.: uma coleção "Halloween" ou uma aba
 * temática futura):
 * 1. Adicione a definição em ITEM_THEMES abaixo (id, nome, ícone e a
 *    ordem em que a seção aparece).
 * 2. Ligue os itens ao tema em ITEM_THEME_BY_ID (itemId -> themeId).
 * 3. Pronto: loja e editor agrupam e recolhem sozinhos. Para uma aba
 *    só daquele tema no futuro, basta filtrar o catálogo por
 *    `themeOfItem(item.id) === 'meu_tema'` — sem refatorar a UI.
 *
 * Item sem tema cai na seção "Outros" automaticamente, então item novo
 * no catálogo nunca some da lista.
 */
export interface ItemTheme {
  id: string;
  label: string;
  icon: string;
}

export const ITEM_THEMES: ItemTheme[] = [
  // Roupas e sapatos
  { id: 'casual', label: 'Casual', icon: '👕' },
  { id: 'agasalho', label: 'Agasalho', icon: '🧥' },
  { id: 'esporte_conforto', label: 'Esporte & Conforto', icon: '🏃' },
  { id: 'social_festa', label: 'Social & Festa', icon: '🎩' },
  { id: 'praia_conforto', label: 'Praia & Conforto', icon: '🏖️' },
  { id: 'fantasia_futuro', label: 'Fantasia & Futuro', icon: '🚀' },
  { id: 'especial', label: 'Social & Esporte', icon: '✨' },
  // Cabelo
  { id: 'cabelo_curto', label: 'Curtos', icon: '💇' },
  { id: 'cabelo_longo', label: 'Longos & Volume', icon: '🦁' },
  { id: 'cabelo_preso', label: 'Presos', icon: '🎀' },
  { id: 'cabelo_ousado', label: 'Ousados', icon: '🔥' },
  // Acessórios
  { id: 'acc_rosto', label: 'No rosto', icon: '😎' },
  { id: 'acc_cabeca', label: 'Na cabeça', icon: '👑' },
  { id: 'acc_corpo', label: 'No corpo', icon: '🎒' },
];

const FALLBACK_THEME: ItemTheme = { id: 'outros', label: 'Outros', icon: '📦' };

/** itemId -> themeId. Um tema principal por item (a seção onde ele mora). */
export const ITEM_THEME_BY_ID: Record<string, string> = {
  // ---- Superior ----
  top_tshirt: 'casual',
  top_tank: 'casual',
  top_denim: 'casual',
  top_flannel: 'casual',
  top_overalls: 'casual',
  top_hoodie: 'agasalho',
  top_hoodie_dark: 'agasalho',
  top_sweater: 'agasalho',
  top_bomber: 'agasalho',
  top_sport: 'esporte_conforto',
  top_pajama: 'esporte_conforto',
  top_polo: 'social_festa',
  top_dress: 'social_festa',
  top_suit: 'social_festa',
  top_cyber: 'fantasia_futuro',
  top_astronaut: 'fantasia_futuro',
  top_crimson: 'fantasia_futuro',
  top_kimono: 'fantasia_futuro',
  // ---- Inferior ----
  bottom_jeans: 'casual',
  bottom_shorts: 'casual',
  bottom_skirt: 'casual',
  bottom_cargo: 'casual',
  bottom_cargo_shorts: 'casual',
  bottom_sweatpants: 'esporte_conforto',
  bottom_sport_shorts: 'esporte_conforto',
  bottom_pleated_skirt: 'social_festa',
  bottom_dress_skirt: 'social_festa',
  bottom_suit_pants: 'social_festa',
  bottom_cyber_pants: 'fantasia_futuro',
  bottom_astro_pants: 'fantasia_futuro',
  bottom_crimson_pants: 'fantasia_futuro',
  // ---- Sapatos ----
  shoe_sneakers: 'casual',
  shoe_high_tops: 'casual',
  shoe_boots: 'casual',
  shoe_sandals: 'casual',
  shoe_flip_flops: 'praia_conforto',
  shoe_barefoot: 'praia_conforto',
  shoe_slippers: 'praia_conforto',
  shoe_dress: 'especial',
  shoe_roller: 'especial',
  // ---- Cabelo ----
  hair_default: 'cabelo_curto',
  hair_side_part: 'cabelo_curto',
  hair_buzz: 'cabelo_curto',
  hair_bob: 'cabelo_curto',
  hair_spiky: 'cabelo_curto',
  hair_bald: 'cabelo_curto',
  hair_curly: 'cabelo_longo',
  hair_long: 'cabelo_longo',
  hair_wavy: 'cabelo_longo',
  hair_braids: 'cabelo_longo',
  hair_afro: 'cabelo_longo',
  hair_bun: 'cabelo_preso',
  hair_twin_tails: 'cabelo_preso',
  hair_ponytail: 'cabelo_preso',
  hair_space_buns: 'cabelo_preso',
  hair_mohawk: 'cabelo_ousado',
  hair_emo: 'cabelo_ousado',
  hair_cap: 'cabelo_ousado',
  // ---- Acessórios ----
  acc_none: 'acc_rosto',
  acc_glasses: 'acc_rosto',
  acc_sunglasses: 'acc_rosto',
  acc_flower: 'acc_rosto',
  acc_bow: 'acc_rosto',
  acc_star_clip: 'acc_rosto',
  acc_crown: 'acc_cabeca',
  acc_halo: 'acc_cabeca',
  acc_cat_ears: 'acc_cabeca',
  acc_horns: 'acc_cabeca',
  acc_party_hat: 'acc_cabeca',
  acc_beanie: 'acc_cabeca',
  acc_wizard_hat: 'acc_cabeca',
  acc_antenna: 'acc_cabeca',
  acc_headphones: 'acc_corpo',
  acc_scarf: 'acc_corpo',
  acc_backpack: 'acc_corpo',
  acc_wings: 'acc_corpo',
};

export function themeOfItem(itemId: string): string {
  return ITEM_THEME_BY_ID[itemId] || FALLBACK_THEME.id;
}

export interface ThemeSection {
  theme: ItemTheme;
  items: CatalogItem[];
}

/**
 * Agrupa itens por tema, na ordem de ITEM_THEMES (Outros por último).
 * Preserva a ordem de entrada dentro de cada tema — quem chama ordena
 * antes (equipado/possuído/preço) e a ordenação continua valendo.
 */
export function groupItemsByTheme(items: CatalogItem[]): ThemeSection[] {
  const byTheme = new Map<string, CatalogItem[]>();
  for (const item of items) {
    const themeId = themeOfItem(item.id);
    const list = byTheme.get(themeId);
    if (list) list.push(item);
    else byTheme.set(themeId, [item]);
  }
  const sections: ThemeSection[] = [];
  for (const theme of ITEM_THEMES) {
    const list = byTheme.get(theme.id);
    if (list && list.length > 0) sections.push({ theme, items: list });
  }
  const rest = byTheme.get(FALLBACK_THEME.id);
  if (rest && rest.length > 0) sections.push({ theme: FALLBACK_THEME, items: rest });
  return sections;
}
