# BuddyPoke Party MVP

**Jogue agora:** https://partypoke.vercel.app

MVP web multiplayer (PC e Celular) inspirado no BuddyPoke com avatares 3D (cel-shading + contorno), lobbies de 4 a 6 jogadores, loja com moedas virtuais, badges individuais por jogo e sincronizacao hibrida (WebRTC P2P + fallback Supabase Realtime).

## Estrutura de Pastas

- `supabase/schema.sql` — Schema completo do PostgreSQL (tabelas, RLS, rate limit, RPCs atomicas, limpeza automatica de DMs em 7 dias e seed).
- `src/app/page.tsx` — Tela de Login e Auto-cadastro (Supabase Auth).
- `src/app/home/page.tsx` — Hub pre-lobby (Perfil, Editor de Avatar 3D, Loja, Amigos online, Chats privados 7d, Criar/Buscar Salas).
- `src/app/lobby/[id]/page.tsx` — Lobby 4-6 jogadores, palco 3D, Pokes/Emotes gratis, chat efemero, votacao com badges, late-join, minigame e podio.
- `src/components/avatar/` — Avatar 3D estilo BuddyPoke e editor.
- `src/components/game/` — Minigame 3D `TargetRushMinigame.tsx` + `TouchControls.tsx` (joystick e botao flutuante multi-touch para celular).
- `src/lib/webrtc.ts` — Transporte Host-Authoritative WebRTC com fallback automatico para Supabase Broadcast (garante funcionamento em 4G/CGNAT).

## Passo a Passo para Subir (Custo R$ 0)

### 1. Supabase
1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. (Opcional para testes rapidos) Em **Authentication > Providers > Email**, desative *Confirm email* se quiser logar imediatamente apos auto-cadastro.
3. (Opcional para limpeza fisica diaria de DMs > 7 dias) Em **Database > Extensions**, habilite `pg_cron` (mesmo sem ele, a politica de RLS ja oculta mensagens com mais de 7 dias na hora).
4. Abra o **SQL Editor**, cole todo o conteudo de `supabase/schema.sql` e clique em **Run**.
5. Copie a **Project URL** e a **anon public key** em **Settings > API**.

### 2. Local ou Vercel
1. Extraia o ZIP e rode:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env.local` e preencha:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=SUA-ANON-KEY
   ```
3. Teste localmente:
   ```bash
   npm run dev
   ```
4. Deploy na **Vercel**: suba a pasta para um repositorio GitHub, importe na Vercel, adicione as 2 variaveis de ambiente acima e clique em **Deploy**.

## Regras de Seguranca (Hardening) Implementadas
- `profiles` nao aceita `UPDATE` direto via cliente (impede alteracao de moedas/XP pelo DevTools).
- Compras (`buy_item`), entrada na sala (`join_lobby`), avatar (`update_avatar_config`) e premios (`finish_round`) rodam via RPCs `SECURITY DEFINER` com `SELECT ... FOR UPDATE`.
- Envio de pokes valida no banco se o item e `is_default` ou consta no `user_inventory`.
- Mensagens privadas filtradas por 7 dias na RLS + job `pg_cron`.
- Mensagens do lobby sao excluidas integralmente do banco no encerramento da partida.
- Cooldown de tiros e normalizacao de vetores validados no Host do minigame.
