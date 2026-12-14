-- ============================================================================
-- MIGRACAO BONK + CORES - TINTURA DE ROUPAS, POKE BONK! E BONK COLETIVO
-- ============================================================================
-- Execute no SQL Editor do Supabase (PostgreSQL 15+), depois da
-- migration_avatars_v2.sql. Idempotente: pode rodar mais de uma vez.
-- Preserva contas, moedas, inventario e avatares salvos (configs antigas
-- sem topColor/bottomColor/shoesColor continuam validas no front).
-- ============================================================================

-- 1. Expande as categorias aceitas em catalog_items com 'clothes_color'
ALTER TABLE public.catalog_items
  DROP CONSTRAINT IF EXISTS catalog_items_category_check;

ALTER TABLE public.catalog_items
  ADD CONSTRAINT catalog_items_category_check
  CHECK (category IN (
    'hair', 'hair_color', 'top', 'bottom', 'shoes', 'clothes_color',
    'outfit', 'accessory', 'mood', 'poke', 'emote', 'group_emote'
  ));

-- 2. Tinturas de roupa (a mesma tintura comprada vale para superior,
--    inferior e sapatos) + poke Bonk! + Bonk Coletivo
INSERT INTO public.catalog_items (id, category, name, description, price_coins, is_default) VALUES
  -- Tinturas gratis
  ('dye_original', 'clothes_color', 'Original',  'Mantém as cores originais da peça', 0, TRUE),
  ('dye_black',    'clothes_color', 'Preto',     'Tinge a peça de preto estiloso', 0, TRUE),
  ('dye_white',    'clothes_color', 'Branco',    'Tinge a peça de branco clean', 0, TRUE),
  -- Tinturas pagas
  ('dye_brown',    'clothes_color', 'Marrom',    'Tom terroso aconchegante', 45, FALSE),
  ('dye_orange',   'clothes_color', 'Laranja',   'Laranja chamativo de festa', 50, FALSE),
  ('dye_yellow',   'clothes_color', 'Amarelo',   'Amarelo sol radiante', 50, FALSE),
  ('dye_red',      'clothes_color', 'Vermelho',  'Vermelho clássico que chama atenção', 55, FALSE),
  ('dye_green',    'clothes_color', 'Verde',     'Verde vibrante da natureza', 55, FALSE),
  ('dye_blue',     'clothes_color', 'Azul',      'Azul elétrico estiloso', 55, FALSE),
  ('dye_mint',     'clothes_color', 'Menta',     'Verde água refrescante', 60, FALSE),
  ('dye_pink',     'clothes_color', 'Rosa',      'Rosa chiclete neon', 60, FALSE),
  ('dye_purple',   'clothes_color', 'Roxo',      'Roxo principal do PartyPoke', 65, FALSE),
  ('dye_gold',     'clothes_color', 'Dourado',   'Dourado de campeão, brilha no palco', 90, FALSE),

  -- Poke em dupla novo: martelão que amassa o alvo
  ('poke_bonk_hammer', 'poke', 'Bonk!',
   'Um martelão cartoon cai na cabeça do alvo, que fica amassado com estrelinhas girando!', 140, FALSE),

  -- Emote de grupo novo: martelões em todos os outros jogadores da sala
  ('group_bonk', 'group_emote', 'Bonk Coletivo!',
   'Você escolhe os alvos e os martelões caem na cabeça deles, um atrás do outro. Só você escapa rindo!', 190, FALSE)
ON CONFLICT (id) DO UPDATE SET
  category = EXCLUDED.category,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_coins = EXCLUDED.price_coins,
  is_default = EXCLUDED.is_default;

-- 3. Avatar padrao de novas contas incluindo as tinturas
ALTER TABLE public.profiles
  ALTER COLUMN avatar_config SET DEFAULT '{
    "skin": "#ffc9a3",
    "hair": "hair_default",
    "hairColor": "color_black",
    "top": "top_tshirt",
    "bottom": "bottom_jeans",
    "shoes": "shoe_sneakers",
    "topColor": "dye_original",
    "bottomColor": "dye_original",
    "shoesColor": "dye_original",
    "accessory": "acc_none",
    "mood": "mood_happy"
  }'::jsonb;

-- 4. RPC update_avatar_config com os 3 slots de tintura (11 params),
--    validando posse de cada tintura igual aos outros slots
DROP FUNCTION IF EXISTS public.update_avatar_config(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  IF p_skin !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Cor de pele invalida.';
  END IF;

  FOR v_check IN
    SELECT * FROM (VALUES
      (p_hair,         'hair'),
      (p_hair_color,   'hair_color'),
      (p_top,          'top'),
      (p_bottom,       'bottom'),
      (p_shoes,        'shoes'),
      (p_top_color,    'clothes_color'),
      (p_bottom_color, 'clothes_color'),
      (p_shoes_color,  'clothes_color'),
      (p_accessory,    'accessory'),
      (p_mood,         'mood')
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
