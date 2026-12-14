-- ============================================================================
-- MIGRACAO DE MINIGAMES - 16 JOGOS REAIS (1 EXISTENTE + 15 NOVOS)
-- ============================================================================
-- Execute no SQL Editor do Supabase.
-- Desativa os 3 clones temporarios do MVP (preservando historico/FKs) e ativa
-- todos os 16 minigames distintos na votacao e nas badges de perfil.
-- ============================================================================

-- Desativa os 3 clones antigos do Tiro ao Alvo
UPDATE public.minigames
SET is_active = FALSE
WHERE id IN ('tiro_relampago', 'alvos_moveis', 'chuva_dourada');

-- Garante Tiro ao Alvo ativo + insere os 15 novos minigames
INSERT INTO public.minigames (id, name, description, duration_sec, is_active) VALUES
  -- Original
  ('tiro_ao_alvo', 'Tiro ao Alvo', 'Acerte alvos 3D antes dos rivais. Ouro vale +25 e bomba tira -10!', 30, TRUE),

  -- Sugestoes de Arena & Acao
  ('sumo_arena', 'Sumô na Arena', 'Plataforma que encolhe! Use Dash para derrubar os rivais da arena.', 35, TRUE),
  ('piso_quebradico', 'Piso Quebradiço', 'Os blocos somem logo após você pisar. Corra, pule e sobreviva!', 35, TRUE),
  ('batata_quente', 'Batata Quente', 'Passe a bomba antes que exploda! Quem segura corre mais rápido.', 40, TRUE),
  ('chao_cores', 'Chão de Cores', 'Corra para a cor exibida no telão antes que o resto da arena caia!', 35, TRUE),
  ('barra_giratoria', 'Barra Giratória', 'Pule as barras neon que aceleram cada vez mais. Cuidado com as vidas!', 35, TRUE),
  ('corrida_coroa', 'Corrida da Coroa', 'Segure a Coroa para pontuar! Rivais usam Dash para roubar de você.', 35, TRUE),
  ('batatinha_frita', 'Batatinha Frita 3D', 'Avance no sinal verde e congele no vermelho ou volta pro início!', 35, TRUE),
  ('corrida_obstaculos', 'Corrida de Obstáculos', 'Desvie de barreiras, pule muros e pegue turbos até a linha de chegada!', 40, TRUE),

  -- Estilo Mario Party
  ('traco_continuo', 'Traço Contínuo', 'Seu carrinho não para! Trace o desenho no chão com a maior precisão.', 30, TRUE),
  ('dominar_areas', 'Dominar Áreas', 'Pinte o chão e feche áreas para dominar! Corte a linha dos rivais.', 40, TRUE),
  ('tambor_ritmico', 'Tambor Rítmico', 'Toque as 4 pistas no ritmo da batida! Combo alto multiplica os pontos.', 35, TRUE),
  ('tabuleiro_envenenado', 'Tabuleiro Envenenado', 'Escolha uma tampa em segredo. Evite o veneno até sobrar o campeão!', 60, TRUE),

  -- Estilo Roblox
  ('ponte_vidro', 'Ponte de Vidro', 'Um vidro aguenta, o outro quebra! Memorize o caminho até o final.', 40, TRUE),
  ('mestre_mandou', 'Mestre Mandou', 'Obedeça ordens rápidas (cores, pular, congelar) sem perder suas vidas!', 35, TRUE),
  ('chuva_blocos', 'Chuva de Blocos', 'Desvie dos blocos que caem do céu enquanto a lava encolhe a arena!', 35, TRUE)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  duration_sec = EXCLUDED.duration_sec,
  is_active = TRUE;
