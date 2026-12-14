-- ============================================================================
-- MIGRACAO AVATARES V2 - BONECOS 3D REFEITOS, ROUPA SUPERIOR/INFERIOR,
-- SAPATOS, CORES DE CABELO, ACESSORIOS, 14 POKES 2P, 6 EMOTES EM GRUPO (2+)
-- E 11 EMOTES SOLO
-- ============================================================================
-- Execute no SQL Editor do Supabase (PostgreSQL 15+).
-- Preserva contas, moedas, inventario e migra compras antigas de outfit_*.
-- ============================================================================

-- 1. Expande as categorias aceitas em catalog_items
ALTER TABLE public.catalog_items
  DROP CONSTRAINT IF EXISTS catalog_items_category_check;

ALTER TABLE public.catalog_items
  ADD CONSTRAINT catalog_items_category_check
  CHECK (category IN (
    'hair', 'hair_color', 'top', 'bottom', 'shoes',
    'outfit', 'accessory', 'mood', 'poke', 'emote', 'group_emote'
  ));

-- 2. Atualiza politica de RLS de lobby_pokes para autorizar tambem group_emote
--    mantendo a trava estrita de posse (is_default ou user_inventory)
DROP POLICY IF EXISTS "lobby_pokes_insert_owned" ON public.lobby_pokes;
CREATE POLICY "lobby_pokes_insert_owned" ON public.lobby_pokes
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.lobby_participants lp
      WHERE lp.lobby_id = lobby_pokes.lobby_id AND lp.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.catalog_items ci
      WHERE ci.id = lobby_pokes.item_id
        AND ci.category IN ('poke', 'emote', 'group_emote')
        AND (
          ci.is_default = TRUE
          OR EXISTS (
            SELECT 1 FROM public.user_inventory ui
            WHERE ui.user_id = auth.uid() AND ui.item_id = ci.id
          )
        )
    )
  );

-- 3. Atualiza o avatar padrao para novas contas
ALTER TABLE public.profiles
  ALTER COLUMN avatar_config SET DEFAULT '{
    "skin": "#ffc9a3",
    "hair": "hair_default",
    "hairColor": "color_black",
    "top": "top_tshirt",
    "bottom": "bottom_jeans",
    "shoes": "shoe_sneakers",
    "accessory": "acc_none",
    "mood": "mood_happy"
  }'::jsonb;

-- 4. Catalogo expandido (2 a 3 opcoes gratis por categoria, restante na loja)
INSERT INTO public.catalog_items (id, category, name, description, price_coins, is_default) VALUES
  -- =========================================================================
  -- CABELOS (3 gratis + 15 loja = 18 estilos)
  -- =========================================================================
  ('hair_default',     'hair', 'Franja Clássica', 'Franja arredondada clássica', 0, TRUE),
  ('hair_side_part',   'hair', 'Repartido',       'Corte repartido de lado', 0, TRUE),
  ('hair_buzz',        'hair', 'Raspado',         'Corte rente estiloso', 0, TRUE),
  ('hair_bob',         'hair', 'Bob',             'Corte arredondado até o queixo', 80, FALSE),
  ('hair_spiky',       'hair', 'Espetado',        'Pontas arrepiadas estilo anime', 90, FALSE),
  ('hair_mohawk',      'hair', 'Moicano',         'Crista punk com laterais raspadas', 120, FALSE),
  ('hair_bun',         'hair', 'Coque',           'Coque alto com fiozinhos soltos', 100, FALSE),
  ('hair_curly',       'hair', 'Cacheado',        'Cachos volumosos ao redor da cabeça', 110, FALSE),
  ('hair_long',        'hair', 'Longo',           'Cabelo comprido com pontas onduladas', 130, FALSE),
  ('hair_wavy',        'hair', 'Ondulado',        'Comprimento médio com ondas laterais', 120, FALSE),
  ('hair_twin_tails',  'hair', 'Maria-chiquinha', 'Duas chiquinhas com elásticos', 140, FALSE),
  ('hair_ponytail',    'hair', 'Rabo de Cavalo',  'Preso alto na parte de trás', 110, FALSE),
  ('hair_braids',      'hair', 'Tranças',         'Duas tranças com presilhas douradas', 135, FALSE),
  ('hair_space_buns',  'hair', 'Coquinhos',       'Dois coques altos estilo gamer', 130, FALSE),
  ('hair_afro',        'hair', 'Black Power',     'Volume arredondado cheio de estilo', 140, FALSE),
  ('hair_emo',         'hair', 'Franja Emo',      'Franja diagonal estilo anos 2000', 115, FALSE),
  ('hair_cap',         'hair', 'Boné Virado',     'Boné aba pra trás com franja', 150, FALSE),
  ('hair_bald',        'hair', 'Careca',          'Visual liso sem cabelo', 40, FALSE),

  -- =========================================================================
  -- CORES DE CABELO (3 gratis + 9 loja = 12 cores)
  -- =========================================================================
  ('color_black',   'hair_color', 'Preto',    'Cor natural preta', 0, TRUE),
  ('color_brown',   'hair_color', 'Castanho', 'Cor natural castanha', 0, TRUE),
  ('color_blonde',  'hair_color', 'Loiro',    'Cor natural loira', 0, TRUE),
  ('color_ginger',  'hair_color', 'Ruivo',    'Tom acobreado vibrante', 45, FALSE),
  ('color_orange',  'hair_color', 'Laranja',  'Laranja chamativo', 50, FALSE),
  ('color_pink',    'hair_color', 'Rosa',     'Rosa chiclete neon', 60, FALSE),
  ('color_blue',    'hair_color', 'Azul',     'Azul elétrico', 60, FALSE),
  ('color_mint',    'hair_color', 'Menta',    'Verde água estiloso', 60, FALSE),
  ('color_green',   'hair_color', 'Verde',    'Verde vibrante', 55, FALSE),
  ('color_purple',  'hair_color', 'Roxo',     'Roxo principal do PartyPoke', 65, FALSE),
  ('color_lilac',   'hair_color', 'Lilás',    'Lavanda pastel', 65, FALSE),
  ('color_white',   'hair_color', 'Branco',   'Platinado estilo anime', 75, FALSE),

  -- =========================================================================
  -- PARTE SUPERIOR / TOPS (3 gratis + 15 loja = 18 peças)
  -- =========================================================================
  ('top_tshirt',      'top', 'Camiseta Básica',     'Camiseta turquesa com gola e bolso', 0, TRUE),
  ('top_tank',        'top', 'Regata Casual',       'Regata leve com listra no peito', 0, TRUE),
  ('top_polo',        'top', 'Polo Clássica',       'Camisa polo marinho com gola', 0, TRUE),
  ('top_hoodie',      'top', 'Moletom Canguru',     'Moletom amarelo com capuz e bolso', 95, FALSE),
  ('top_hoodie_dark', 'top', 'Moletom Dark',        'Moletom roxo e preto estiloso', 110, FALSE),
  ('top_denim',       'top', 'Jaqueta Jeans',       'Jaqueta aberta sobre camiseta branca', 130, FALSE),
  ('top_bomber',      'top', 'Jaqueta Bomber',      'Jaqueta colegial bicolor', 145, FALSE),
  ('top_flannel',     'top', 'Camisa Xadrez',       'Flanela aberta estilo street', 120, FALSE),
  ('top_dress',       'top', 'Blusa Laço',          'Mangas bufantes e faixa com laço', 125, FALSE),
  ('top_overalls',    'top', 'Peitoral Macacão',    'Camiseta com alças e botões dourados', 135, FALSE),
  ('top_sport',       'top', 'Camisa Esportiva #7', 'Uniforme atlético número 7', 115, FALSE),
  ('top_sweater',     'top', 'Suéter Tricô',        'Suéter roxo com gola alta e faixa', 110, FALSE),
  ('top_pajama',      'top', 'Blusa Pijama',        'Pijama azul celeste com lua crescente', 105, FALSE),
  ('top_cyber',       'top', 'Jaqueta Cyber',       'Visual futurista com núcleo neon', 175, FALSE),
  ('top_suit',        'top', 'Paletó Executivo',    'Blazer com camisa, gravata e lapelas', 180, FALSE),
  ('top_crimson',     'top', 'Armadura Carmesim',   'Manto real, cinto dourado e gema', 220, FALSE),
  ('top_astronaut',   'top', 'Traje Astronauta',    'Painel espacial com mochila de ar', 230, FALSE),
  ('top_kimono',      'top', 'Kimono Neon',         'Corte tradicional com faixa obi', 210, FALSE),

  -- =========================================================================
  -- PARTE INFERIOR / BOTTOMS (3 gratis + 10 loja = 13 peças)
  -- =========================================================================
  ('bottom_jeans',         'bottom', 'Calça Jeans',      'Jeans clássico azul com barra', 0, TRUE),
  ('bottom_shorts',        'bottom', 'Shorts Básico',    'Shorts confortável para o dia a dia', 0, TRUE),
  ('bottom_skirt',         'bottom', 'Saia Básica',      'Saia leve com cintura marcada', 0, TRUE),
  ('bottom_sweatpants',    'bottom', 'Calça Moletom',    'Calça confortável com punhos', 75, FALSE),
  ('bottom_cargo',         'bottom', 'Calça Cargo',      'Calça preta com bolsos laterais 3D', 110, FALSE),
  ('bottom_cargo_shorts',  'bottom', 'Bermuda Cargo',    'Bermuda oliva com bolsos táticos', 90, FALSE),
  ('bottom_sport_shorts',  'bottom', 'Shorts Esportivo', 'Shorts de corrida com listra neon', 85, FALSE),
  ('bottom_pleated_skirt', 'bottom', 'Saia Plissada',    'Saia estilosa com faixa na barra', 100, FALSE),
  ('bottom_dress_skirt',   'bottom', 'Saia Rodada',      'Saia longa rodada com acabamento branco', 115, FALSE),
  ('bottom_cyber_pants',   'bottom', 'Calça Cyber',      'Calça tecnológica com faixas ciano', 135, FALSE),
  ('bottom_suit_pants',    'bottom', 'Calça Social',     'Calça de alfaiataria alinhada', 120, FALSE),
  ('bottom_crimson_pants', 'bottom', 'Calça Carmesim',   'Grevas reais com detalhes dourados', 145, FALSE),
  ('bottom_astro_pants',   'bottom', 'Calça Astronauta', 'Calça espacial com faixas coral', 150, FALSE),

  -- =========================================================================
  -- SAPATOS (3 gratis + 6 loja = 9 modelos)
  -- =========================================================================
  ('shoe_sneakers',   'shoes', 'Tênis Clássico',  'Tênis coral com sola branca e cadarço', 0, TRUE),
  ('shoe_flip_flops', 'shoes', 'Chinelo',         'Chinelo menta pra jogar de boa', 0, TRUE),
  ('shoe_barefoot',   'shoes', 'Descalço',        'Sem sapato no palco', 0, TRUE),
  ('shoe_high_tops',  'shoes', 'Tênis Cano Alto', 'Cano alto estiloso com detalhe branco', 95, FALSE),
  ('shoe_boots',      'shoes', 'Bota',            'Bota marrom com tira e fivela', 110, FALSE),
  ('shoe_sandals',    'shoes', 'Sandália',        'Sandália com tira vermelha e adorno', 85, FALSE),
  ('shoe_dress',      'shoes', 'Sapato Social',   'Bico fino envernizado para o pódio', 120, FALSE),
  ('shoe_slippers',   'shoes', 'Pantufa',         'Pantufa fofa com pompom e orelhinhas', 105, FALSE),
  ('shoe_roller',     'shoes', 'Patins',          'Patins roxo com 4 rodinhas douradas', 165, FALSE),

  -- =========================================================================
  -- ACESSORIOS (3 gratis + 15 loja = 18 itens)
  -- =========================================================================
  ('acc_none',       'accessory', 'Nenhum',           'Sem acessório equipado', 0, TRUE),
  ('acc_glasses',    'accessory', 'Óculos',           'Armação redonda estilosa', 0, TRUE),
  ('acc_flower',     'accessory', 'Flor',             'Flor delicada no cabelo', 0, TRUE),
  ('acc_headphones', 'accessory', 'Headset Pro',      'Fones over-ear com microfone e LED', 95, FALSE),
  ('acc_sunglasses', 'accessory', 'Óculos de Sol',    'Lentes escuras com reflexo', 80, FALSE),
  ('acc_crown',      'accessory', 'Coroa do Rei',     'Coroa dourada com gemas coloridas', 250, FALSE),
  ('acc_halo',       'accessory', 'Auréola',          'Auréola flutuante brilhante', 200, FALSE),
  ('acc_cat_ears',   'accessory', 'Orelhas de Gato',  'Orelhinhas que combinam com o cabelo', 130, FALSE),
  ('acc_horns',      'accessory', 'Chifres',          'Chifres estilo diabinho', 135, FALSE),
  ('acc_party_hat',  'accessory', 'Chapéu de Festa',  'Cone listrado com pompom', 105, FALSE),
  ('acc_bow',        'accessory', 'Laço',             'Laço rosa no topo do cabelo', 85, FALSE),
  ('acc_star_clip',  'accessory', 'Presilha Estrela', 'Estrelinha dourada lateral', 75, FALSE),
  ('acc_beanie',     'accessory', 'Gorro',            'Gorro menta com pompom branco', 115, FALSE),
  ('acc_wizard_hat', 'accessory', 'Chapéu de Mago',   'Chapéu pontudo com estrelas', 190, FALSE),
  ('acc_antenna',    'accessory', 'Anteninhas',       'Antenas alienígenas neon', 140, FALSE),
  ('acc_scarf',      'accessory', 'Cachecol',         'Cachecol vermelho listrado', 120, FALSE),
  ('acc_backpack',   'accessory', 'Mochila',          'Mochila aventureira nas costas', 160, FALSE),
  ('acc_wings',      'accessory', 'Asinhas',          'Asas celestes nas costas', 240, FALSE),

  -- =========================================================================
  -- HUMORES (2 gratis + 3 loja = 5 humores)
  -- =========================================================================
  ('mood_happy', 'mood', 'De Boa',     'Sorriso padrão e balanço leve', 0, TRUE),
  ('mood_cool',  'mood', 'Confiante',  'Postura firme e olhar tranquilo', 0, TRUE),
  ('mood_hype',  'mood', 'Hypado',     'Pulando de empolgação', 80, FALSE),
  ('mood_angry', 'mood', 'Pistola',    'Sobrancelha fechada pronto pro PvP', 80, FALSE),
  ('mood_love',  'mood', 'Apaixonado', 'Olhos brilhando no lobby', 90, FALSE),

  -- =========================================================================
  -- EMOTES SOLO (3 gratis + 8 loja = 11 emotes)
  -- =========================================================================
  ('emote_wave',      'emote', 'Acenar',    'Aceno animado com a mão', 0, TRUE),
  ('emote_jump',      'emote', 'Pular',     'Pulo elástico estilo cartoon', 0, TRUE),
  ('emote_gg',        'emote', 'Manda GG',  'Comemoração rápida de vitória', 0, TRUE),
  ('emote_dance',     'emote', 'Dançar',    'Passinho de dança no ritmo', 110, FALSE),
  ('emote_spin',      'emote', 'Girar',     'Pirueta 360° no ar', 95, FALSE),
  ('emote_celebrate', 'emote', 'Comemorar', 'Pulos e braços pro alto!', 115, FALSE),
  ('emote_laugh',     'emote', 'Rir',       'Gargalhada de dobrar o corpo', 100, FALSE),
  ('emote_cry',       'emote', 'Chorar',    'Chorando com lágrimas 3D', 105, FALSE),
  ('emote_heart',     'emote', 'Coração',   'Coração 3D flutuando na cabeça', 135, FALSE),
  ('emote_bye',       'emote', 'Tchau',     'Despedida balançando o corpo', 85, FALSE),
  ('emote_taunt',     'emote', 'Provocar',  'Mostra quem manda na badge', 125, FALSE),

  -- =========================================================================
  -- POKES EM DUPLA 2P (3 gratis + 11 loja = 14 interacoes de 2 pessoas)
  -- =========================================================================
  ('poke_wave',      'poke', 'Acenar',         'Cumprimento clássico entre dois avatares', 0, TRUE),
  ('poke_hug',       'poke', 'Abraço',         'Abraço clássico com coração 3D', 0, TRUE),
  ('poke_highfive',  'poke', 'Toca Aqui!',     'High-five sincronizado pulando juntos', 0, TRUE),
  ('poke_fistbump',  'poke', 'Soquinho',       'Cumprimento de punho com estrelinha', 95, FALSE),
  ('poke_push',      'poke', 'Empurrão',       'Empurra o amigo de brincadeira pro lado', 105, FALSE),
  ('poke_bonk',      'poke', 'Cascudo',        'Cascudo cômico com estrelinha 3D', 110, FALSE),
  ('poke_tickle',    'poke', 'Cócegas',        'Faz cócegas até o amigo cair na risada', 115, FALSE),
  ('poke_heart',     'poke', 'Coração',        'Envia um coração gigante pro amigo', 120, FALSE),
  ('poke_scare',     'poke', 'Susto!',         'Assusta o amigo fazendo ele pular pra trás', 125, FALSE),
  ('poke_slap',      'poke', 'Tapa Clássico',  'Tapão dramático clássico do Orkut', 130, FALSE),
  ('poke_kiss',      'poke', 'Beijinho',       'Beijinho carinhoso com coração 3D', 140, FALSE),
  ('poke_kick',      'poke', 'Voadora',        'Voadora clássica que joga o amigo longe', 145, FALSE),
  ('poke_dance_duo', 'poke', 'Dança em Dupla', 'Passinho sincronizado frente a frente', 150, FALSE),
  ('poke_duel',      'poke', 'Duelo Anime',    'Encarada e golpe sincronizado no ar', 160, FALSE),

  -- =========================================================================
  -- EMOTES EM GRUPO 2+ / TODA A SALA (2 gratis + 4 loja = 6 emotes coletivos)
  -- =========================================================================
  ('group_ola',       'group_emote', 'Ola da Galera',    'Onda sincronizada passando por todos na sala!', 0, TRUE),
  ('group_party',     'group_emote', 'Festa da Sala',    'Todo mundo pula e comemora junto!', 0, TRUE),
  ('group_bow',       'group_emote', 'Reverência',       'Toda a sala faz reverência sincronizada', 115, FALSE),
  ('group_spin_sync', 'group_emote', 'Pirueta em Grupo', 'Giro 360° sincronizado com toda a galera', 130, FALSE),
  ('group_cheer',     'group_emote', 'Torcida Geral',    'Braços pro alto e pulos alternados na sala', 140, FALSE),
  ('group_conga',     'group_emote', 'Dança Coletiva',   'Coreografia sincronizada com todos do lobby!', 150, FALSE)
ON CONFLICT (id) DO UPDATE SET
  category = EXCLUDED.category,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_coins = EXCLUDED.price_coins,
  is_default = EXCLUDED.is_default;

-- 5. Migra compras antigas de outfit_* para o par top_* + bottom_* equivalente
INSERT INTO public.user_inventory (user_id, item_id)
SELECT ui.user_id, mapped.new_id
FROM public.user_inventory ui
JOIN (VALUES
  ('outfit_hoodie',  'top_hoodie_dark'),
  ('outfit_hoodie',  'bottom_sweatpants'),
  ('outfit_cyber',   'top_cyber'),
  ('outfit_cyber',   'bottom_cyber_pants'),
  ('outfit_suit',    'top_suit'),
  ('outfit_suit',    'bottom_suit_pants'),
  ('outfit_crimson', 'top_crimson'),
  ('outfit_crimson', 'bottom_crimson_pants')
) AS mapped(old_id, new_id) ON mapped.old_id = ui.item_id
ON CONFLICT DO NOTHING;

-- 6. Migra perfis existentes para o novo formato de avatar_config
UPDATE public.profiles
SET avatar_config = jsonb_build_object(
  'skin',      COALESCE(avatar_config->>'skin', '#ffc9a3'),
  'hair',      COALESCE(avatar_config->>'hair', 'hair_default'),
  'hairColor', COALESCE(avatar_config->>'hairColor', 'color_black'),
  'top',       COALESCE(
                 avatar_config->>'top',
                 CASE avatar_config->>'outfit'
                   WHEN 'outfit_hoodie'  THEN 'top_hoodie_dark'
                   WHEN 'outfit_cyber'   THEN 'top_cyber'
                   WHEN 'outfit_suit'    THEN 'top_suit'
                   WHEN 'outfit_crimson' THEN 'top_crimson'
                   ELSE 'top_tshirt'
                 END
               ),
  'bottom',    COALESCE(
                 avatar_config->>'bottom',
                 CASE avatar_config->>'outfit'
                   WHEN 'outfit_hoodie'  THEN 'bottom_sweatpants'
                   WHEN 'outfit_cyber'   THEN 'bottom_cyber_pants'
                   WHEN 'outfit_suit'    THEN 'bottom_suit_pants'
                   WHEN 'outfit_crimson' THEN 'bottom_crimson_pants'
                   ELSE 'bottom_jeans'
                 END
               ),
  'shoes',     COALESCE(avatar_config->>'shoes', 'shoe_sneakers'),
  'accessory', COALESCE(avatar_config->>'accessory', 'acc_none'),
  'mood',      COALESCE(avatar_config->>'mood', 'mood_happy')
)
WHERE avatar_config->>'top' IS NULL
   OR avatar_config->>'bottom' IS NULL
   OR avatar_config->>'shoes' IS NULL
   OR avatar_config->>'hairColor' IS NULL;

-- 7. Atualiza RPC update_avatar_config com validacao server-side dos 7 slots
DROP FUNCTION IF EXISTS public.update_avatar_config(TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.update_avatar_config(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.update_avatar_config(
  p_skin TEXT,
  p_hair TEXT,
  p_hair_color TEXT,
  p_top TEXT,
  p_bottom TEXT,
  p_shoes TEXT,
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

  v_config := jsonb_build_object(
    'skin',      p_skin,
    'hair',      p_hair,
    'hairColor', p_hair_color,
    'top',       p_top,
    'bottom',    p_bottom,
    'shoes',     p_shoes,
    'accessory', p_accessory,
    'mood',      p_mood
  );

  UPDATE public.profiles
  SET avatar_config = v_config,
      updated_at = now()
  WHERE id = v_uid;

  RETURN v_config;
END;
$$;
