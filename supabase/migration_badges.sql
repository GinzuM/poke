-- ============================================================================
-- BADGES V2 (OPCIONAL): 10 tiers x 10 niveis por minigame
-- ============================================================================
-- O front ja calcula o nivel da badge a partir do XP, entao o sistema novo
-- funciona SEM rodar isto. Esta migration so mantem a coluna
-- user_minigame_stats.level coerente com a curva nova no banco.
-- Nao mexe em XP, vitorias, moedas nem no nivel global (calc_level intacto).
-- Idempotente: pode rodar mais de uma vez.
-- ============================================================================

-- Curva da badge: xp(L) = 40*(L-1) + 3.5*(L-1)^2, L de 1 a 100.
CREATE OR REPLACE FUNCTION public.calc_badge_level(p_xp INTEGER)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT LEAST(100, GREATEST(1,
    floor((-40 + sqrt(1600 + 14 * greatest(COALESCE(p_xp, 0), 0)::numeric)) / 7)::integer + 1
  ));
$$;

-- Recalcula o nivel salvo de todas as badges existentes a partir do XP.
UPDATE public.user_minigame_stats
SET level = public.calc_badge_level(xp);
