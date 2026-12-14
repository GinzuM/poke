-- ============================================================================
-- MIGRACAO LOJA + HUMORES - 8 HUMORES NOVOS (TOTAL 13)
-- ============================================================================
-- Execute no SQL Editor do Supabase (PostgreSQL 15+), depois da
-- migration_avatars_v2.sql e da migration_bonk_cores.sql.
-- Idempotente: pode rodar mais de uma vez. Nao altera precos existentes,
-- contas, moedas, inventario nem avatares salvos.
-- A loja/editor redesenhados sao so front-end e nao precisam de SQL;
-- este arquivo so cadastra os humores novos no catalogo para compra.
-- ============================================================================

INSERT INTO public.catalog_items (id, category, name, description, price_coins, is_default) VALUES
  ('mood_sleepy', 'mood', 'Sonolento', 'Cabeça pesando, bocejando no lobby',        70,  FALSE),
  ('mood_shy',    'mood', 'Tímido',    'Cabecinha baixa e mãos juntinhas',           75,  FALSE),
  ('mood_zen',    'mood', 'Zen',       'Flutuando em paz, respiração profunda',      85,  FALSE),
  ('mood_dizzy',  'mood', 'Tonto',     'Cambaleando com estrelinha girando',         85,  FALSE),
  ('mood_party',  'mood', 'Festeiro',  'Dancinha sem parar, braços pro alto',        95,  FALSE),
  ('mood_robot',  'mood', 'Robô',      'Movimentos travados estilo robozinho',       100, FALSE),
  ('mood_zombie', 'mood', 'Zumbi',     'Braços esticados arrastando pelo lobby',     110, FALSE),
  ('mood_evil',   'mood', 'Diabinho',  'Esfregando as mãos com sorriso malvado',     120, FALSE)
ON CONFLICT (id) DO UPDATE SET
  category = EXCLUDED.category,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_coins = EXCLUDED.price_coins,
  is_default = EXCLUDED.is_default;
