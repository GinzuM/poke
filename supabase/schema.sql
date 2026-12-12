-- ============================================================================
-- BUDDYPOKE PARTY MVP - SCHEMA POSTGRESQL / SUPABASE (HARDENED)
-- ============================================================================
-- Executar no SQL Editor do Supabase (PostgreSQL 15+).
-- Inclui: tabelas, indices, RLS estrito, rate-limiting, RPCs atomicas
-- (SECURITY DEFINER), limpeza automatica de DMs (7 dias) e seed inicial.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. FUNCAO DE CALCULO DE NIVEL (progressiva: Lv 1 = 0 XP, Lv 2 = 100 XP...)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calc_level(p_xp INTEGER)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT floor(sqrt(greatest(COALESCE(p_xp, 0), 0)::numeric / 100.0))::integer + 1;
$$;

-- ----------------------------------------------------------------------------
-- 2. TABELAS PRINCIPAIS
-- ----------------------------------------------------------------------------

-- Perfis de usuarios (sem UPDATE direto via client para proteger coins/xp)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL
    CHECK (char_length(username) BETWEEN 3 AND 20 AND username ~ '^[a-zA-Z0-9_]+$'),
  username_customized BOOLEAN NOT NULL DEFAULT FALSE,
  coins INTEGER NOT NULL DEFAULT 120 CHECK (coins >= 0),
  global_xp INTEGER NOT NULL DEFAULT 0 CHECK (global_xp >= 0),
  global_level INTEGER NOT NULL DEFAULT 1 CHECK (global_level >= 1),
  avatar_config JSONB NOT NULL DEFAULT '{
    "skin": "#f5cba7",
    "hair": "hair_default",
    "outfit": "outfit_default",
    "accessory": "acc_none",
    "mood": "mood_happy"
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Catalogo fixo de itens (cosmeticos, humores, pokes, emotes)
CREATE TABLE IF NOT EXISTS public.catalog_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('hair', 'outfit', 'accessory', 'mood', 'poke', 'emote')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_coins INTEGER NOT NULL DEFAULT 0 CHECK (price_coins >= 0),
  is_default BOOLEAN NOT NULL DEFAULT FALSE
);

-- Inventario de itens desbloqueados (compra unica, uso ilimitado e gratuito)
CREATE TABLE IF NOT EXISTS public.user_inventory (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

-- Extrato imutavel de moedas (Ledger para auditoria e prevencao de fraude)
CREATE TABLE IF NOT EXISTS public.transactions_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delta_coins INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('signup_bonus', 'shop_purchase', 'match_reward')),
  reference_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Amizades
CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_unique_pair
  ON public.friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

-- Mensagens Privadas (retencao maxima de 7 dias)
CREATE TABLE IF NOT EXISTS public.direct_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_dm_pair_created
  ON public.direct_messages (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id), created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_created_at
  ON public.direct_messages (created_at);

-- Catalogo de Minigames
CREATE TABLE IF NOT EXISTS public.minigames (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 30 CHECK (duration_sec BETWEEN 10 AND 180),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Progresso individual por minigame (gera as badges exibidas no perfil e votacao)
CREATE TABLE IF NOT EXISTS public.user_minigame_stats (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  minigame_id TEXT NOT NULL REFERENCES public.minigames(id) ON DELETE CASCADE,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  games_played INTEGER NOT NULL DEFAULT 0 CHECK (games_played >= 0),
  PRIMARY KEY (user_id, minigame_id)
);

-- Lobbies (4 a 6 jogadores por padrao; permite 2-6 no schema para testes rapidos)
CREATE TABLE IF NOT EXISTS public.lobbies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 40),
  host_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  max_players INTEGER NOT NULL DEFAULT 6 CHECK (max_players BETWEEN 2 AND 6),
  selection_mode TEXT NOT NULL DEFAULT 'vote' CHECK (selection_mode IN ('vote', 'random')),
  total_rounds INTEGER NOT NULL DEFAULT 3 CHECK (total_rounds BETWEEN 1 AND 10),
  current_round INTEGER NOT NULL DEFAULT 0 CHECK (current_round >= 0),
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'voting', 'intro', 'playing', 'round_results', 'podium')),
  current_vote_options TEXT[] NOT NULL DEFAULT '{}',
  current_minigame_id TEXT REFERENCES public.minigames(id),
  match_started_at TIMESTAMPTZ,
  last_match_summary JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Participantes do Lobby
CREATE TABLE IF NOT EXISTS public.lobby_participants (
  lobby_id UUID NOT NULL REFERENCES public.lobbies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'active' CHECK (role IN ('active', 'waiting_next_round')),
  score INTEGER NOT NULL DEFAULT 0,
  last_round_points INTEGER NOT NULL DEFAULT 0,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (lobby_id, user_id)
);

-- Chat Efemero do Lobby (apagado integralmente ao final da partida)
CREATE TABLE IF NOT EXISTS public.lobby_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id UUID NOT NULL REFERENCES public.lobbies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lobby_messages_lobby ON public.lobby_messages (lobby_id, created_at ASC);
ALTER TABLE public.lobby_messages REPLICA IDENTITY FULL;

-- Pokes e Reacoes enviados no Lobby (uso gratuito; validado contra inventario)
CREATE TABLE IF NOT EXISTS public.lobby_pokes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id UUID NOT NULL REFERENCES public.lobbies(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES public.catalog_items(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Votos de Minigame por rodada
CREATE TABLE IF NOT EXISTS public.lobby_votes (
  lobby_id UUID NOT NULL REFERENCES public.lobbies(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  minigame_id TEXT NOT NULL REFERENCES public.minigames(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (lobby_id, round_number, user_id)
);

-- ----------------------------------------------------------------------------
-- 3. TRIGGER DE AUTO-CADASTRO E RATE LIMITING
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_nick TEXT;
  v_clean_nick TEXT;
  v_customized BOOLEAN := FALSE;
BEGIN
  v_raw_nick := COALESCE(NEW.raw_user_meta_data->>'username', '');
  v_clean_nick := regexp_replace(v_raw_nick, '[^a-zA-Z0-9_]', '', 'g');

  IF char_length(v_clean_nick) BETWEEN 3 AND 20 THEN
    -- Verifica colisao antes de atribuir
    IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(v_clean_nick)) THEN
      v_clean_nick := 'player_' || substr(replace(NEW.id::text, '-', ''), 1, 8);
    ELSE
      v_customized := TRUE;
    END IF;
  ELSE
    v_clean_nick := 'player_' || substr(replace(NEW.id::text, '-', ''), 1, 8);
  END IF;

  INSERT INTO public.profiles (id, username, username_customized, coins)
  VALUES (NEW.id, v_clean_nick, v_customized, 120);

  INSERT INTO public.transactions_ledger (user_id, delta_coins, reason, reference_id)
  VALUES (NEW.id, 120, 'signup_bonus', 'initial_grant');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Rate Limit anti-flood em mensagens (max 1 msg a cada 700ms por usuario)
CREATE OR REPLACE FUNCTION public.enforce_message_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_last TIMESTAMPTZ;
BEGIN
  IF TG_TABLE_NAME = 'direct_messages' THEN
    SELECT max(created_at) INTO v_last FROM public.direct_messages WHERE sender_id = NEW.sender_id;
  ELSIF TG_TABLE_NAME = 'lobby_messages' THEN
    SELECT max(created_at) INTO v_last FROM public.lobby_messages WHERE user_id = NEW.user_id;
  END IF;

  IF v_last IS NOT NULL AND (now() - v_last) < interval '700 milliseconds' THEN
    RAISE EXCEPTION 'Rate limit excedido. Aguarde um instante antes de enviar outra mensagem.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dm_rate_limit ON public.direct_messages;
CREATE TRIGGER trg_dm_rate_limit
  BEFORE INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_message_rate_limit();

DROP TRIGGER IF EXISTS trg_lobby_msg_rate_limit ON public.lobby_messages;
CREATE TRIGGER trg_lobby_msg_rate_limit
  BEFORE INSERT ON public.lobby_messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_message_rate_limit();

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (PRINCIPLE OF LEAST PRIVILEGE)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.minigames ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_minigame_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobbies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobby_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobby_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobby_pokes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobby_votes ENABLE ROW LEVEL SECURITY;

-- PROFILES: leitura publica para autenticados; escrita SOMENTE via RPCs
DROP POLICY IF EXISTS "profiles_select_auth" ON public.profiles;
CREATE POLICY "profiles_select_auth" ON public.profiles
  FOR SELECT TO authenticated USING (true);

-- CATALOG_ITEMS & MINIGAMES: somente leitura
DROP POLICY IF EXISTS "catalog_select_auth" ON public.catalog_items;
CREATE POLICY "catalog_select_auth" ON public.catalog_items
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "minigames_select_auth" ON public.minigames;
CREATE POLICY "minigames_select_auth" ON public.minigames
  FOR SELECT TO authenticated USING (true);

-- USER_INVENTORY: usuario ve apenas o proprio inventario; escrita somente via RPC buy_item
DROP POLICY IF EXISTS "inventory_select_own" ON public.user_inventory;
CREATE POLICY "inventory_select_own" ON public.user_inventory
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- TRANSACTIONS_LEDGER: leitura apenas do proprio extrato
DROP POLICY IF EXISTS "ledger_select_own" ON public.transactions_ledger;
CREATE POLICY "ledger_select_own" ON public.transactions_ledger
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- USER_MINIGAME_STATS: leitura liberada (para badges no perfil e votacao); escrita somente via RPC
DROP POLICY IF EXISTS "stats_select_auth" ON public.user_minigame_stats;
CREATE POLICY "stats_select_auth" ON public.user_minigame_stats
  FOR SELECT TO authenticated USING (true);

-- FRIENDSHIPS
DROP POLICY IF EXISTS "friendships_select_involved" ON public.friendships;
CREATE POLICY "friendships_select_involved" ON public.friendships
  FOR SELECT TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

DROP POLICY IF EXISTS "friendships_insert_requester" ON public.friendships;
CREATE POLICY "friendships_insert_requester" ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requester_id AND status = 'pending');

DROP POLICY IF EXISTS "friendships_update_addressee" ON public.friendships;
CREATE POLICY "friendships_update_addressee" ON public.friendships
  FOR UPDATE TO authenticated
  USING (auth.uid() = addressee_id)
  WITH CHECK (auth.uid() = addressee_id AND status = 'accepted');

DROP POLICY IF EXISTS "friendships_delete_involved" ON public.friendships;
CREATE POLICY "friendships_delete_involved" ON public.friendships
  FOR DELETE TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- DIRECT_MESSAGES (Filtro imediato de 7 dias na leitura!)
DROP POLICY IF EXISTS "dm_select_7days" ON public.direct_messages;
CREATE POLICY "dm_select_7days" ON public.direct_messages
  FOR SELECT TO authenticated
  USING (
    (auth.uid() = sender_id OR auth.uid() = receiver_id)
    AND created_at >= now() - interval '7 days'
  );

DROP POLICY IF EXISTS "dm_insert_sender" ON public.direct_messages;
CREATE POLICY "dm_insert_sender" ON public.direct_messages
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND sender_id <> receiver_id);

-- LOBBIES: leitura para publicas, salas onde voce participa, ou salas de amigos aceitos
DROP POLICY IF EXISTS "lobbies_select_visible" ON public.lobbies;
CREATE POLICY "lobbies_select_visible" ON public.lobbies
  FOR SELECT TO authenticated
  USING (
    is_public = TRUE
    OR host_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.lobby_participants lp
      WHERE lp.lobby_id = lobbies.id AND lp.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = lobbies.host_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = lobbies.host_id)
        )
    )
  );

-- LOBBY_PARTICIPANTS: leitura para autenticados em lobbies visiveis; escrita via RPC
DROP POLICY IF EXISTS "participants_select_auth" ON public.lobby_participants;
CREATE POLICY "participants_select_auth" ON public.lobby_participants
  FOR SELECT TO authenticated USING (true);

-- LOBBY_MESSAGES: restrito estritamente a quem esta na sala
DROP POLICY IF EXISTS "lobby_msg_select_member" ON public.lobby_messages;
CREATE POLICY "lobby_msg_select_member" ON public.lobby_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lobby_participants lp
      WHERE lp.lobby_id = lobby_messages.lobby_id AND lp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "lobby_msg_insert_member" ON public.lobby_messages;
CREATE POLICY "lobby_msg_insert_member" ON public.lobby_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.lobby_participants lp
      WHERE lp.lobby_id = lobby_messages.lobby_id AND lp.user_id = auth.uid()
    )
  );

-- LOBBY_POKES: restrito a participantes E valida posse do item no catalogo/inventario
DROP POLICY IF EXISTS "lobby_pokes_select_member" ON public.lobby_pokes;
CREATE POLICY "lobby_pokes_select_member" ON public.lobby_pokes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lobby_participants lp
      WHERE lp.lobby_id = lobby_pokes.lobby_id AND lp.user_id = auth.uid()
    )
  );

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
        AND ci.category IN ('poke', 'emote')
        AND (
          ci.is_default = TRUE
          OR EXISTS (
            SELECT 1 FROM public.user_inventory ui
            WHERE ui.user_id = auth.uid() AND ui.item_id = ci.id
          )
        )
    )
  );

-- LOBBY_VOTES: leitura para membros da sala; escrita via RPC cast_vote
DROP POLICY IF EXISTS "lobby_votes_select_member" ON public.lobby_votes;
CREATE POLICY "lobby_votes_select_member" ON public.lobby_votes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lobby_participants lp
      WHERE lp.lobby_id = lobby_votes.lobby_id AND lp.user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 5. RPCs ATOMICAS E SEGURAS (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 5.1 Atualizar apelido vinculado a conta
CREATE OR REPLACE FUNCTION public.update_username(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := trim(p_username);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  IF char_length(v_clean) NOT BETWEEN 3 AND 20 OR v_clean !~ '^[a-zA-Z0-9_]+$' THEN
    RAISE EXCEPTION 'Apelido deve ter 3 a 20 caracteres (apenas letras, numeros e _).';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE lower(username) = lower(v_clean) AND id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'Este apelido ja esta em uso.';
  END IF;

  UPDATE public.profiles
  SET username = v_clean,
      username_customized = TRUE,
      updated_at = now()
  WHERE id = auth.uid();

  RETURN jsonb_build_object('ok', true, 'username', v_clean);
END;
$$;

-- 5.2 Atualizar Avatar (valida estritamente posse dos itens no banco)
CREATE OR REPLACE FUNCTION public.update_avatar_config(
  p_skin TEXT,
  p_hair TEXT,
  p_outfit TEXT,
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

  -- Verifica se cada item pertence a categoria correta e esta desbloqueado
  FOR v_check IN
    SELECT * FROM (VALUES
      (p_hair, 'hair'),
      (p_outfit, 'outfit'),
      (p_accessory, 'accessory'),
      (p_mood, 'mood')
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
    'skin', p_skin,
    'hair', p_hair,
    'outfit', p_outfit,
    'accessory', p_accessory,
    'mood', p_mood
  );

  UPDATE public.profiles
  SET avatar_config = v_config,
      updated_at = now()
  WHERE id = v_uid;

  RETURN v_config;
END;
$$;

-- 5.3 Compra atomica na loja (bloqueio de linha + ledger imutavel)
CREATE OR REPLACE FUNCTION public.buy_item(p_item_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item RECORD;
  v_coins INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  SELECT * INTO v_item FROM public.catalog_items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item nao encontrado.';
  END IF;

  IF v_item.is_default THEN
    RAISE EXCEPTION 'Este item ja e gratuito por padrao.';
  END IF;

  -- Bloqueia saldo do usuario para impedir race condition (gasto duplo)
  SELECT coins INTO v_coins FROM public.profiles WHERE id = v_uid FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.user_inventory WHERE user_id = v_uid AND item_id = p_item_id) THEN
    RAISE EXCEPTION 'Voce ja possui este item.';
  END IF;

  IF v_coins < v_item.price_coins THEN
    RAISE EXCEPTION 'Moedas insuficientes.';
  END IF;

  UPDATE public.profiles
  SET coins = coins - v_item.price_coins,
      updated_at = now()
  WHERE id = v_uid;

  INSERT INTO public.user_inventory (user_id, item_id) VALUES (v_uid, p_item_id);

  INSERT INTO public.transactions_ledger (user_id, delta_coins, reason, reference_id)
  VALUES (v_uid, -v_item.price_coins, 'shop_purchase', p_item_id);

  RETURN jsonb_build_object(
    'ok', true,
    'item_id', p_item_id,
    'remaining_coins', v_coins - v_item.price_coins
  );
END;
$$;

-- 5.4 Criar Lobby (4-6 jogadores padrao)
CREATE OR REPLACE FUNCTION public.create_lobby(
  p_name TEXT,
  p_is_public BOOLEAN DEFAULT TRUE,
  p_max_players INTEGER DEFAULT 6,
  p_selection_mode TEXT DEFAULT 'vote',
  p_total_rounds INTEGER DEFAULT 3
)
RETURNS public.lobbies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
  v_lobby public.lobbies;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  IF p_max_players NOT BETWEEN 2 AND 6 THEN
    RAISE EXCEPTION 'Capacidade da sala deve ser entre 2 e 6 jogadores.';
  END IF;

  IF p_total_rounds NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Rodadas devem estar entre 1 e 10.';
  END IF;

  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.lobbies (
    code, name, host_id, is_public, max_players, selection_mode, total_rounds
  )
  VALUES (
    v_code, trim(p_name), v_uid, p_is_public, p_max_players, p_selection_mode, p_total_rounds
  )
  RETURNING * INTO v_lobby;

  INSERT INTO public.lobby_participants (lobby_id, user_id, role)
  VALUES (v_lobby.id, v_uid, 'active');

  RETURN v_lobby;
END;
$$;

-- 5.5 Entrar no Lobby (Trava atomica de capacidade + suporte a Late-Join)
CREATE OR REPLACE FUNCTION public.join_lobby(
  p_lobby_id UUID DEFAULT NULL,
  p_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
  v_count INTEGER;
  v_existing RECORD;
  v_role TEXT;
  v_is_friend BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  IF p_lobby_id IS NOT NULL THEN
    SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  ELSIF p_code IS NOT NULL THEN
    SELECT * INTO v_lobby FROM public.lobbies WHERE upper(code) = upper(trim(p_code)) FOR UPDATE;
  ELSE
    RAISE EXCEPTION 'Informe o ID ou codigo da sala.';
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sala nao encontrada.';
  END IF;

  -- Se ja estiver na sala, apenas retorna o estado atual
  SELECT * INTO v_existing
  FROM public.lobby_participants
  WHERE lobby_id = v_lobby.id AND user_id = v_uid;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'lobby_id', v_lobby.id,
      'role', v_existing.role,
      'late_join', v_existing.role = 'waiting_next_round',
      'status', v_lobby.status
    );
  END IF;

  -- Validacao de sala privada: precisa do codigo OU ser amigo aceito do host
  IF NOT v_lobby.is_public AND v_lobby.host_id <> v_uid THEN
    SELECT EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = v_uid AND f.addressee_id = v_lobby.host_id)
          OR (f.addressee_id = v_uid AND f.requester_id = v_lobby.host_id)
        )
    ) INTO v_is_friend;

    IF NOT v_is_friend AND (p_code IS NULL OR upper(trim(p_code)) <> upper(v_lobby.code)) THEN
      RAISE EXCEPTION 'Sala privada. Informe o codigo correto ou seja amigo do anfitriao.';
    END IF;
  END IF;

  SELECT count(*) INTO v_count FROM public.lobby_participants WHERE lobby_id = v_lobby.id;
  IF v_count >= v_lobby.max_players THEN
    RAISE EXCEPTION 'Sala lotada (%/%).', v_count, v_lobby.max_players;
  END IF;

  -- Se a partida ja comecou, entra na fila para a proxima escolha de jogo
  IF v_lobby.status = 'waiting' THEN
    v_role := 'active';
  ELSE
    v_role := 'waiting_next_round';
  END IF;

  INSERT INTO public.lobby_participants (lobby_id, user_id, role)
  VALUES (v_lobby.id, v_uid, v_role);

  RETURN jsonb_build_object(
    'lobby_id', v_lobby.id,
    'role', v_role,
    'late_join', v_role = 'waiting_next_round',
    'status', v_lobby.status,
    'message', CASE
      WHEN v_role = 'waiting_next_round'
      THEN 'A partida ja comecou! Voce entrara automaticamente na proxima escolha de jogo.'
      ELSE 'Entrada confirmada no lobby.'
    END
  );
END;
$$;

-- 5.6 Sair do Lobby (transfere host ou apaga sala vazia)
CREATE OR REPLACE FUNCTION public.leave_lobby(p_lobby_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
  v_next_host UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Nao autenticado';
  END IF;

  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true);
  END IF;

  DELETE FROM public.lobby_participants
  WHERE lobby_id = p_lobby_id AND user_id = v_uid;

  SELECT user_id INTO v_next_host
  FROM public.lobby_participants
  WHERE lobby_id = p_lobby_id
  ORDER BY joined_at ASC
  LIMIT 1;

  IF v_next_host IS NULL THEN
    -- Ultimo jogador saiu: apaga a sala e todo chat efemero em cascata
    DELETE FROM public.lobbies WHERE id = p_lobby_id;
  ELSIF v_lobby.host_id = v_uid THEN
    UPDATE public.lobbies SET host_id = v_next_host, updated_at = now() WHERE id = p_lobby_id;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 5.7 Iniciar Partida ou Avancar para Proxima Rodada (promove late-joiners!)
CREATE OR REPLACE FUNCTION public.start_next_round(p_lobby_id UUID)
RETURNS public.lobbies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
  v_options TEXT[];
  v_picked TEXT;
  v_next_round INTEGER;
BEGIN
  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sala nao encontrada.'; END IF;
  IF v_lobby.host_id <> v_uid THEN RAISE EXCEPTION 'Apenas o anfitriao pode iniciar.'; END IF;

  -- Promove jogadores que chegaram durante a partida para ativos nesta escolha de jogo
  UPDATE public.lobby_participants
  SET role = 'active'
  WHERE lobby_id = p_lobby_id AND role = 'waiting_next_round';

  IF v_lobby.status = 'waiting' THEN
    v_next_round := 1;
    UPDATE public.lobby_participants
    SET score = 0, last_round_points = 0
    WHERE lobby_id = p_lobby_id;
  ELSIF v_lobby.status = 'round_results' THEN
    v_next_round := v_lobby.current_round + 1;
  ELSE
    RAISE EXCEPTION 'Estado invalido para iniciar rodada: %', v_lobby.status;
  END IF;

  -- Sorteia ate 4 minigames ativos aleatorios
  SELECT array_agg(id) INTO v_options
  FROM (
    SELECT id FROM public.minigames
    WHERE is_active = TRUE
    ORDER BY random()
    LIMIT 4
  ) s;

  IF v_options IS NULL OR array_length(v_options, 1) = 0 THEN
    RAISE EXCEPTION 'Nenhum minigame ativo cadastrado.';
  END IF;

  DELETE FROM public.lobby_votes
  WHERE lobby_id = p_lobby_id AND round_number = v_next_round;

  IF v_lobby.selection_mode = 'vote' THEN
    UPDATE public.lobbies
    SET status = 'voting',
        current_round = v_next_round,
        current_vote_options = v_options,
        current_minigame_id = NULL,
        match_started_at = COALESCE(match_started_at, now()),
        last_match_summary = NULL,
        updated_at = now()
    WHERE id = p_lobby_id
    RETURNING * INTO v_lobby;
  ELSE
    v_picked := v_options[1];
    UPDATE public.lobbies
    SET status = 'intro',
        current_round = v_next_round,
        current_vote_options = ARRAY[v_picked],
        current_minigame_id = v_picked,
        match_started_at = COALESCE(match_started_at, now()),
        last_match_summary = NULL,
        updated_at = now()
    WHERE id = p_lobby_id
    RETURNING * INTO v_lobby;
  END IF;

  RETURN v_lobby;
END;
$$;

-- 5.8 Registrar voto na rodada atual (valida opcoes sorteadas)
CREATE OR REPLACE FUNCTION public.cast_vote(p_lobby_id UUID, p_minigame_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Nao autenticado'; END IF;

  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sala nao encontrada.'; END IF;
  IF v_lobby.status <> 'voting' THEN RAISE EXCEPTION 'Votacao encerrada.'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.lobby_participants
    WHERE lobby_id = p_lobby_id AND user_id = v_uid AND role = 'active'
  ) THEN
    RAISE EXCEPTION 'Apenas jogadores ativos podem votar.';
  END IF;

  IF NOT (p_minigame_id = ANY(v_lobby.current_vote_options)) THEN
    RAISE EXCEPTION 'Opcao fora das 4 sorteadas nesta rodada.';
  END IF;

  INSERT INTO public.lobby_votes (lobby_id, round_number, user_id, minigame_id)
  VALUES (p_lobby_id, v_lobby.current_round, v_uid, p_minigame_id)
  ON CONFLICT (lobby_id, round_number, user_id)
  DO UPDATE SET minigame_id = EXCLUDED.minigame_id, created_at = now();

  RETURN jsonb_build_object('ok', true, 'minigame_id', p_minigame_id);
END;
$$;

-- 5.9 Encerrar votacao e ir para tela de Apresentacao/Provocacao (Badges)
CREATE OR REPLACE FUNCTION public.lock_vote_to_intro(p_lobby_id UUID)
RETURNS public.lobbies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
  v_winner TEXT;
BEGIN
  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sala nao encontrada.'; END IF;
  IF v_lobby.host_id <> v_uid THEN RAISE EXCEPTION 'Apenas o anfitriao pode travar a votacao.'; END IF;
  IF v_lobby.status <> 'voting' THEN RETURN v_lobby; END IF;

  -- Apura mais votado com desempate aleatorio
  SELECT minigame_id INTO v_winner
  FROM public.lobby_votes
  WHERE lobby_id = p_lobby_id AND round_number = v_lobby.current_round
  GROUP BY minigame_id
  ORDER BY count(*) DESC, random()
  LIMIT 1;

  IF v_winner IS NULL THEN
    v_winner := v_lobby.current_vote_options[1 + floor(random() * array_length(v_lobby.current_vote_options, 1))::int];
  END IF;

  UPDATE public.lobbies
  SET status = 'intro',
      current_minigame_id = v_winner,
      updated_at = now()
  WHERE id = p_lobby_id
  RETURNING * INTO v_lobby;

  RETURN v_lobby;
END;
$$;

-- 5.10 Iniciar execucao do minigame
CREATE OR REPLACE FUNCTION public.begin_minigame(p_lobby_id UUID)
RETURNS public.lobbies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
BEGIN
  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sala nao encontrada.'; END IF;
  IF v_lobby.host_id <> v_uid THEN RAISE EXCEPTION 'Apenas o anfitriao.'; END IF;
  IF v_lobby.status <> 'intro' THEN RETURN v_lobby; END IF;

  UPDATE public.lobbies
  SET status = 'playing', updated_at = now()
  WHERE id = p_lobby_id
  RETURNING * INTO v_lobby;

  RETURN v_lobby;
END;
$$;

-- 5.11 Finalizar Rodada (XP individual por jogo + Placar + Finaliza Partida se ultima rodada)
-- Regras aplicadas no servidor:
--   * XP do minigame: todos os ativos ganham, com bonus de colocacao -> sobe nivel da badge
--   * Ao fim da ultima rodada:
--       - Moedas: APENAS TOP 3 (escala por qtd de jogadores e qtd de rodadas)
--       - XP Global: TODOS ganham (maior classificacao = mais XP)
--       - Chat do lobby: APAGADO completamente (nao fica salvo)
CREATE OR REPLACE FUNCTION public.finish_round(
  p_lobby_id UUID,
  p_round_scores JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
  v_row RECORD;
  v_rank INTEGER := 0;
  v_pts INTEGER;
  v_mg_xp INTEGER;
  v_new_mg_xp INTEGER;
  v_active_count INTEGER;
  v_mult NUMERIC;
  v_base_coin_pool NUMERIC;
  v_coins_earned INTEGER;
  v_xp_factor NUMERIC;
  v_global_xp_earned INTEGER;
  v_new_global_xp INTEGER;
  v_summary JSONB := '[]'::jsonb;
BEGIN
  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sala nao encontrada.'; END IF;
  IF v_lobby.host_id <> v_uid THEN RAISE EXCEPTION 'Apenas o anfitriao pode encerrar a rodada.'; END IF;
  IF v_lobby.status <> 'playing' THEN RAISE EXCEPTION 'Rodada nao esta em andamento.'; END IF;

  -- Ordena pontuacoes enviadas pelo host (limitadas para evitar overflow) apenas para ativos
  FOR v_row IN
    SELECT
      lp.user_id,
      GREATEST(0, LEAST(COALESCE((elem->>'points')::int, 0), 5000)) AS raw_points
    FROM public.lobby_participants lp
    LEFT JOIN LATERAL (
      SELECT e FROM jsonb_array_elements(COALESCE(p_round_scores, '[]'::jsonb)) e
      WHERE e->>'user_id' = lp.user_id::text
      LIMIT 1
    ) elem_sub ON TRUE
    CROSS JOIN LATERAL (SELECT COALESCE(elem_sub.e, '{}'::jsonb) AS elem) x
    WHERE lp.lobby_id = p_lobby_id AND lp.role = 'active'
    ORDER BY raw_points DESC, lp.joined_at ASC
  LOOP
    v_rank := v_rank + 1;
    -- Pontos da rodada para o ranking geral do lobby
    v_pts := CASE v_rank
      WHEN 1 THEN 100
      WHEN 2 THEN 75
      WHEN 3 THEN 55
      WHEN 4 THEN 40
      WHEN 5 THEN 30
      ELSE 20
    END + LEAST(v_row.raw_points / 10, 50);

    UPDATE public.lobby_participants
    SET score = score + v_pts,
        last_round_points = v_pts
    WHERE lobby_id = p_lobby_id AND user_id = v_row.user_id;

    -- XP especifico do minigame (sobe o nivel da badge daquele jogo)
    v_mg_xp := CASE v_rank
      WHEN 1 THEN 95
      WHEN 2 THEN 75
      WHEN 3 THEN 60
      WHEN 4 THEN 45
      WHEN 5 THEN 35
      ELSE 25
    END;

    INSERT INTO public.user_minigame_stats (user_id, minigame_id, xp, level, wins, games_played)
    VALUES (
      v_row.user_id,
      v_lobby.current_minigame_id,
      v_mg_xp,
      public.calc_level(v_mg_xp),
      CASE WHEN v_rank = 1 THEN 1 ELSE 0 END,
      1
    )
    ON CONFLICT (user_id, minigame_id) DO UPDATE
    SET xp = public.user_minigame_stats.xp + v_mg_xp,
        level = public.calc_level(public.user_minigame_stats.xp + v_mg_xp),
        wins = public.user_minigame_stats.wins + CASE WHEN v_rank = 1 THEN 1 ELSE 0 END,
        games_played = public.user_minigame_stats.games_played + 1
    RETURNING xp INTO v_new_mg_xp;
  END LOOP;

  -- Se ainda houver rodadas restantes, vai para placar parcial
  IF v_lobby.current_round < v_lobby.total_rounds THEN
    UPDATE public.lobbies
    SET status = 'round_results', updated_at = now()
    WHERE id = p_lobby_id;

    RETURN jsonb_build_object('finished', false, 'status', 'round_results');
  END IF;

  -- ==========================================================================
  -- FIM DA PARTIDA: DISTRIBUI MOEDAS (SO TOP 3) + XP GLOBAL (TODOS) + LIMPA CHAT
  -- ==========================================================================
  SELECT count(*) INTO v_active_count
  FROM public.lobby_participants
  WHERE lobby_id = p_lobby_id AND role = 'active';

  -- Multiplicador por tamanho da sala
  v_mult := CASE
    WHEN v_active_count >= 6 THEN 1.75
    WHEN v_active_count = 5 THEN 1.50
    WHEN v_active_count = 4 THEN 1.25
    WHEN v_active_count >= 2 THEN 1.00
    ELSE 0.50 -- treino solo
  END;

  v_base_coin_pool := (v_lobby.total_rounds * 12.0) * v_mult;
  v_rank := 0;

  FOR v_row IN
    SELECT lp.user_id, lp.score, p.username
    FROM public.lobby_participants lp
    JOIN public.profiles p ON p.id = lp.user_id
    WHERE lp.lobby_id = p_lobby_id AND lp.role = 'active'
    ORDER BY lp.score DESC, lp.joined_at ASC
  LOOP
    v_rank := v_rank + 1;

    -- Moedas EXCLUSIVAS para o Top 3
    IF v_rank = 1 THEN
      v_coins_earned := round(v_base_coin_pool * 1.00)::int;
    ELSIF v_rank = 2 THEN
      v_coins_earned := round(v_base_coin_pool * 0.60)::int;
    ELSIF v_rank = 3 THEN
      v_coins_earned := round(v_base_coin_pool * 0.35)::int;
    ELSE
      v_coins_earned := 0;
    END IF;

    -- XP Global para TODOS (escala por classificacao, rodadas e tamanho da sala)
    v_xp_factor := CASE v_rank
      WHEN 1 THEN 1.00
      WHEN 2 THEN 0.80
      WHEN 3 THEN 0.65
      WHEN 4 THEN 0.50
      WHEN 5 THEN 0.40
      ELSE 0.30
    END;
    v_global_xp_earned := GREATEST(15, round((v_lobby.total_rounds * 35.0) * v_mult * v_xp_factor)::int);

    UPDATE public.profiles
    SET coins = coins + v_coins_earned,
        global_xp = global_xp + v_global_xp_earned,
        global_level = public.calc_level(global_xp + v_global_xp_earned),
        updated_at = now()
    WHERE id = v_row.user_id
    RETURNING global_xp INTO v_new_global_xp;

    IF v_coins_earned > 0 THEN
      INSERT INTO public.transactions_ledger (user_id, delta_coins, reason, reference_id)
      VALUES (v_row.user_id, v_coins_earned, 'match_reward', p_lobby_id::text);
    END IF;

    v_summary := v_summary || jsonb_build_object(
      'user_id', v_row.user_id,
      'username', v_row.username,
      'rank', v_rank,
      'score', v_row.score,
      'coins_earned', v_coins_earned,
      'xp_earned', v_global_xp_earned,
      'new_level', public.calc_level(v_new_global_xp)
    );
  END LOOP;

  -- APAGA HISTORICO DE CHAT E POKES DO LOBBY AO FINAL DA PARTIDA
  DELETE FROM public.lobby_messages WHERE lobby_id = p_lobby_id;
  DELETE FROM public.lobby_pokes WHERE lobby_id = p_lobby_id;
  DELETE FROM public.lobby_votes WHERE lobby_id = p_lobby_id;

  UPDATE public.lobbies
  SET status = 'podium',
      last_match_summary = v_summary,
      updated_at = now()
  WHERE id = p_lobby_id;

  RETURN jsonb_build_object('finished', true, 'status', 'podium', 'summary', v_summary);
END;
$$;

-- 5.12 Voltar para espera no lobby apos o Podio
CREATE OR REPLACE FUNCTION public.reset_lobby_to_waiting(p_lobby_id UUID)
RETURNS public.lobbies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lobby public.lobbies;
BEGIN
  SELECT * INTO v_lobby FROM public.lobbies WHERE id = p_lobby_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sala nao encontrada.'; END IF;
  IF v_lobby.host_id <> v_uid THEN RAISE EXCEPTION 'Apenas o anfitriao.'; END IF;

  UPDATE public.lobby_participants
  SET role = 'active', score = 0, last_round_points = 0
  WHERE lobby_id = p_lobby_id;

  DELETE FROM public.lobby_messages WHERE lobby_id = p_lobby_id;
  DELETE FROM public.lobby_pokes WHERE lobby_id = p_lobby_id;
  DELETE FROM public.lobby_votes WHERE lobby_id = p_lobby_id;

  UPDATE public.lobbies
  SET status = 'waiting',
      current_round = 0,
      current_vote_options = '{}',
      current_minigame_id = NULL,
      match_started_at = NULL,
      updated_at = now()
  WHERE id = p_lobby_id
  RETURNING * INTO v_lobby;

  RETURN v_lobby;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'lobbies',
    'lobby_participants',
    'lobby_messages',
    'lobby_pokes',
    'lobby_votes',
    'direct_messages',
    'friendships'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 7. LIMPEZA AUTOMATICA DE DMs COM MAIS DE 7 DIAS (pg_cron)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'purge_old_direct_messages_7d',
      '0 3 * * *',
      $job$DELETE FROM public.direct_messages WHERE created_at < now() - interval '7 days';$job$
    );
  ELSE
    RAISE NOTICE 'Extensao pg_cron nao habilitada. Ative pg_cron em Database > Extensions para limpeza fisica diaria (a RLS ja oculta DMs > 7 dias imediatamente).';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Aviso ao agendar pg_cron: %', SQLERRM;
END $$;

-- ----------------------------------------------------------------------------
-- 8. SEED INICIAL (CATALOGO + MINIGAMES)
-- ----------------------------------------------------------------------------

INSERT INTO public.catalog_items (id, category, name, description, price_coins, is_default) VALUES
  -- Cabelos
  ('hair_default', 'hair', 'Clássico', 'Corte padrão estilo Buddy', 0, TRUE),
  ('hair_spiky', 'hair', 'Espetado Anime', 'Cabelo arrepiado clássico dos anos 2000', 80, FALSE),
  ('hair_bob', 'hair', 'Franja Lisa', 'Corte reto estilizado', 80, FALSE),
  ('hair_mohawk', 'hair', 'Moicano Punk', 'Crista vermelha chamativa', 120, FALSE),
  ('hair_bun', 'hair', 'Coque Duplo', 'Estilo retrô gamer', 100, FALSE),

  -- Roupas
  ('outfit_default', 'outfit', 'Camiseta Básica', 'Visual casual inicial', 0, TRUE),
  ('outfit_hoodie', 'outfit', 'Moletom Dark', 'Moletom roxo e preto', 90, FALSE),
  ('outfit_cyber', 'outfit', 'Jaqueta Cyber', 'Visual neon futurista', 150, FALSE),
  ('outfit_suit', 'outfit', 'Terno Executivo', 'Para impor respeito no pódio', 180, FALSE),
  ('outfit_crimson', 'outfit', 'Armadura Carmesim', 'Estilo chefe de fase', 220, FALSE),

  -- Acessórios
  ('acc_none', 'accessory', 'Nenhum', 'Sem acessório equipado', 0, TRUE),
  ('acc_headphones', 'accessory', 'Headset Pro', 'Fones over-ear sempre na cabeça', 70, FALSE),
  ('acc_glasses', 'accessory', 'Óculos Escuros', 'Estilo retrô cool', 60, FALSE),
  ('acc_crown', 'accessory', 'Coroa do Rei', 'Reservada para quem vive no Top 3', 250, FALSE),
  ('acc_halo', 'accessory', 'Auréola Neon', 'Flutua sobre o avatar', 200, FALSE),

  -- Humores (Animação Idle + Expressão Facial)
  ('mood_happy', 'mood', 'De Boa', 'Sorriso padrão e balanço leve', 0, TRUE),
  ('mood_cool', 'mood', 'Confiante', 'Expressão séria e postura firme', 50, FALSE),
  ('mood_hype', 'mood', 'Hypado', 'Pulando de empolgação', 80, FALSE),
  ('mood_angry', 'mood', 'Pistola', 'Sobrancelha fechada pronto pro PvP', 80, FALSE),
  ('mood_love', 'mood', 'Apaixonado', 'Olhos brilhando no lobby', 90, FALSE),

  -- Pokes (Ações em dupla no lobby - compra única, envio grátis!)
  ('poke_wave', 'poke', 'Acenar', 'Cumprimento clássico entre dois avatares', 0, TRUE),
  ('poke_hug', 'poke', 'Abraço', 'Abraço clássico do BuddyPoke', 60, FALSE),
  ('poke_bonk', 'poke', 'Cascudo', 'Dá um cascudo cômico no amigo', 100, FALSE),
  ('poke_kick', 'poke', 'Voadora', 'Chute clássico que manda o amigo voando', 140, FALSE),

  -- Emotes (Reações solo no lobby - compra única, envio grátis!)
  ('emote_gg', 'emote', 'Manda GG', 'Comemoração rápida', 0, TRUE),
  ('emote_dance', 'emote', 'Dancinha', 'Passinho provocativo antes do jogo', 110, FALSE),
  ('emote_taunt', 'emote', 'Provocar', 'Mostra quem manda na badge', 130, FALSE)
ON CONFLICT (id) DO NOTHING;

-- Minigames (MVP: todos usam a engine 3D Tiro ao Alvo com regras distintas para testar votacao + badges)
INSERT INTO public.minigames (id, name, description, duration_sec, is_active) VALUES
  ('tiro_ao_alvo', 'Tiro ao Alvo', 'Acerte os alvos 3D antes dos rivais. Alvo dourado vale 25 pts!', 30, TRUE),
  ('tiro_relampago', 'Tiro Relâmpago', 'Alvos menores e rápidos. Reflexo puro sob pressão!', 25, TRUE),
  ('alvos_moveis', 'Alvos Móveis', 'Os alvos deslizam pela arena. Cuidado com as bombas (-10 pts)!', 30, TRUE),
  ('chuva_dourada', 'Chuva Dourada', 'Frenesi de alvos múltiplos valendo o dobro na reta final!', 25, TRUE)
ON CONFLICT (id) DO NOTHING;
