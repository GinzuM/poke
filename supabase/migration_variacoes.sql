-- ============================================================================
-- MIGRACAO VARIACOES - CADA PECA TEM SUAS VARIACOES DE COR (BARATINHAS)
-- ============================================================================
-- Execute no SQL Editor do Supabase (PostgreSQL 15+), depois da
-- migration_bonk_cores.sql. Idempotente: pode rodar mais de uma vez.
--
-- Como funciona: comprar a variacao vermelha do Sueter Trico NAO libera
-- vermelho para outra peca. Cada peca x cor e um desbloqueio proprio:
--   original / preto / branco .. gratis
--   cores comuns ............... 15 moedas (marrom, vermelho, laranja,
--                                 amarelo, verde, azul)
--   cores vibrantes ............ 20 moedas (menta, rosa, roxo)
--   dourado .................... 30 moedas
-- Quem comprou uma cor dye_* no sistema antigo mantem um passe legado
-- valido para qualquer peca, para ninguem perder o que ja pagou.
-- ============================================================================

-- 1. Expande as categorias aceitas em catalog_items com 'variant'
ALTER TABLE public.catalog_items
  DROP CONSTRAINT IF EXISTS catalog_items_category_check;

ALTER TABLE public.catalog_items
  ADD CONSTRAINT catalog_items_category_check
  CHECK (category IN (
    'hair', 'hair_color', 'top', 'bottom', 'shoes', 'clothes_color',
    'variant', 'outfit', 'accessory', 'mood', 'poke', 'emote', 'group_emote'
  ));

-- 2. Gera as variacoes de todas as pecas (superior/inferior/sapatos,
--    menos o descalco) em todas as cores, com id var_<peca>_<cor>.
--    Ex.: var_top_sweater_dye_red, var_shoe_sneakers_dye_gold.
INSERT INTO public.catalog_items (id, category, name, description, price_coins, is_default)
SELECT
  'var_' || piece.id || '_' || color.id,
  'variant',
  piece.name || ' — ' || color.name,
  'Variação ' || lower(color.name) || ' só do ' || piece.name || '.',
  CASE color.id
    WHEN 'dye_original' THEN 0
    WHEN 'dye_black'    THEN 0
    WHEN 'dye_white'    THEN 0
    WHEN 'dye_mint'     THEN 20
    WHEN 'dye_pink'     THEN 20
    WHEN 'dye_purple'   THEN 20
    WHEN 'dye_gold'     THEN 30
    ELSE 15
  END,
  color.id IN ('dye_original', 'dye_black', 'dye_white')
FROM public.catalog_items piece
CROSS JOIN public.catalog_items color
WHERE piece.category IN ('top', 'bottom', 'shoes')
  AND piece.id <> 'shoe_barefoot'
  AND color.category = 'clothes_color'
ON CONFLICT (id) DO UPDATE SET
  category = EXCLUDED.category,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_coins = EXCLUDED.price_coins,
  is_default = EXCLUDED.is_default;

-- 3. RPC update_avatar_config (mesma assinatura de 11 params): a cor de
--    cada peca valida pela variacao daquela peca, OU pela cor dye_* antiga
--    no inventario (passe legado), OU cor gratis. Descalco nao tem variacao.
DROP FUNCTION IF EXISTS public.update_avatar_config(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.update_avatar_config(
  p_skin TEXT,
  p_hair TEXT,
  p_hair_color TEXT,
  p_top TEXT,
  p_bottom TEXT,
  p_shoes TEXT,
  p_top_color TEXT,
  p_bottom_color TEXT,
  p_shoes_color TEXT,
  p_accessory TEXT,
  p_mood TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_config JSONB;
  v_check RECORD;
  v_color RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  IF p_skin !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Cor de pele invalida.';
  END IF;

  -- Slots comuns: posse do proprio item (ou item gratis)
  FOR v_check IN
    SELECT * FROM (VALUES
      (p_hair,       'hair'),
      (p_hair_color, 'hair_color'),
      (p_top,        'top'),
      (p_bottom,     'bottom'),
      (p_shoes,      'shoes'),
      (p_accessory,  'accessory'),
      (p_mood,       'mood')
    ) AS t(item_id, expected_cat)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.catalog_items ci
      WHERE ci.id = v_check.item_id
        AND ci.category = v_check.expected_cat
        AND (
          ci.is_default = TRUE
          OR EXISTS (
            SELECT 1 FROM public.user_inventory ui
            WHERE ui.user_id = v_uid AND ui.item_id = ci.id
          )
        )
    ) THEN
      RAISE EXCEPTION 'Item nao desbloqueado ou invalido: %', v_check.item_id;
    END IF;
  END LOOP;

  -- Cor de cada peca: variacao daquela peca, passe legado dye_* ou gratis
  FOR v_color IN
    SELECT * FROM (VALUES
      (p_top,    p_top_color),
      (p_bottom, p_bottom_color),
      (p_shoes,  p_shoes_color)
    ) AS t(piece_id, color_id)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.catalog_items ci
      WHERE ci.id = v_color.color_id
        AND ci.category = 'clothes_color'
    ) THEN
      RAISE EXCEPTION 'Cor invalida: %', v_color.color_id;
    END IF;

    IF v_color.piece_id = 'shoe_barefoot' THEN
      CONTINUE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.catalog_items ci
      WHERE ci.id = v_color.color_id
        AND (
          ci.is_default = TRUE
          OR EXISTS (
            SELECT 1 FROM public.user_inventory ui
            WHERE ui.user_id = v_uid
              AND ui.item_id IN (
                v_color.color_id,
                'var_' || v_color.piece_id || '_' || v_color.color_id
              )
          )
        )
    ) THEN
      RAISE EXCEPTION 'Variacao nao desbloqueada: % na cor %',
        v_color.piece_id, v_color.color_id;
    END IF;
  END LOOP;

  v_config := jsonb_build_object(
    'skin',        p_skin,
    'hair',        p_hair,
    'hairColor',   p_hair_color,
    'top',         p_top,
    'bottom',      p_bottom,
    'shoes',       p_shoes,
    'topColor',    p_top_color,
    'bottomColor', p_bottom_color,
    'shoesColor',  p_shoes_color,
    'accessory',   p_accessory,
    'mood',        p_mood
  );

  UPDATE public.profiles
  SET avatar_config = v_config,
      updated_at = now()
  WHERE id = v_uid;

  RETURN v_config;
END;
$$;
