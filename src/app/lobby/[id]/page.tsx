'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Canvas } from '@react-three/fiber';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Crown,
  Send,
  Play,
  Sparkles,
  Copy,
  Trophy,
  Coins,
  AlertTriangle,
  MessageSquare,
} from 'lucide-react';
import {
  CatalogItem,
  Lobby,
  LobbyMessage,
  LobbyParticipant,
  LobbyPoke,
  LobbyVote,
  Minigame,
  MinigameStat,
  Profile,
} from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { PlayerCardModal } from '@/components/profile/PlayerCardModal';
import { VotePhase } from '@/components/lobby/VotePhase';
import { ActivePokeScene, PokeOverlay } from '@/components/lobby/PokeOverlay';
import { TargetRushMinigame } from '@/components/game/TargetRushMinigame';

export default function LobbyPage() {
  const params = useParams<{ id: string }>();
  const lobbyId = params.id;
  const router = useRouter();

  const [me, setMe] = useState<Profile | null>(null);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [participants, setParticipants] = useState<LobbyParticipant[]>([]);
  const [messages, setMessages] = useState<LobbyMessage[]>([]);
  const [votes, setVotes] = useState<LobbyVote[]>([]);
  const [minigames, setMinigames] = useState<Minigame[]>([]);
  const [allStats, setAllStats] = useState<MinigameStat[]>([]);
  const [unlockedReactions, setUnlockedReactions] = useState<CatalogItem[]>([]);

  const [chatText, setChatText] = useState('');
  const [lateJoinBanner, setLateJoinBanner] = useState<string | null>(null);
  const [inspectProfile, setInspectProfile] = useState<Profile | null>(null);
  const [dmTarget, setDmTarget] = useState<Profile | null>(null);
  const [dmText, setDmText] = useState('');
  const [dmFeedback, setDmFeedback] = useState<string | null>(null);
  const [pokeTargetId, setPokeTargetId] = useState<string>('');
  const [activePoke, setActivePoke] = useState<ActivePokeScene | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const participantsRef = useRef<LobbyParticipant[]>([]);
  participantsRef.current = participants;

  async function refreshLobbyData(uid: string) {
    const supabase = getSupabase();
    const [lobRes, partRes, msgRes, voteRes] = await Promise.all([
      supabase.from('lobbies').select('*').eq('id', lobbyId).maybeSingle(),
      supabase
        .from('lobby_participants')
        .select('*, profile:profiles(*)')
        .eq('lobby_id', lobbyId)
        .order('joined_at', { ascending: true }),
      supabase
        .from('lobby_messages')
        .select('*')
        .eq('lobby_id', lobbyId)
        .order('created_at', { ascending: true })
        .limit(100),
      supabase.from('lobby_votes').select('*').eq('lobby_id', lobbyId),
    ]);

    if (!lobRes.data) {
      router.replace('/home');
      return;
    }

    const loadedLobby = lobRes.data as Lobby;
    const loadedParts = ((partRes.data as any[]) || []).map((r) => ({
      ...r,
      profile: r.profile as Profile,
    })) as LobbyParticipant[];

    setLobby(loadedLobby);
    setParticipants(loadedParts);
    setMessages((msgRes.data as LobbyMessage[]) || []);
    setVotes((voteRes.data as LobbyVote[]) || []);

    // Carrega badges de todos os jogadores da sala em uma unica query
    const userIds = loadedParts.map((p) => p.user_id);
    if (userIds.length > 0) {
      const { data: statsData } = await supabase
        .from('user_minigame_stats')
        .select('*')
        .in('user_id', userIds);
      if (statsData) setAllStats(statsData as MinigameStat[]);
    }

    // Atualiza proprio perfil (coins/xp apos podio)
    const { data: myProf } = await supabase.from('profiles').select('*').eq('id', uid).single();
    if (myProf) setMe(myProf as Profile);
  }

  useEffect(() => {
    const supabase = getSupabase();
    let mounted = true;

    async function init() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.replace('/');
        return;
      }
      const uid = session.user.id;

      // Garante participacao via RPC (respeitando limite e regra de late-join)
      const { data: joinRes, error: joinErr } = await supabase.rpc('join_lobby', {
        p_lobby_id: lobbyId,
      });
      if (joinErr) {
        alert(joinErr.message);
        router.replace('/home');
        return;
      }

      if (typeof window !== 'undefined') {
        const storedNotice = sessionStorage.getItem(`late_join_${lobbyId}`);
        if (storedNotice) {
          setLateJoinBanner(storedNotice);
          sessionStorage.removeItem(`late_join_${lobbyId}`);
        } else if (joinRes?.late_join) {
          setLateJoinBanner(
            'A partida já começou! Você entrou na fila e participará na próxima escolha de jogo.'
          );
        }
      }

      const [mgRes, catRes, invRes] = await Promise.all([
        supabase.from('minigames').select('*').eq('is_active', true),
        supabase.from('catalog_items').select('*').in('category', ['poke', 'emote']),
        supabase.from('user_inventory').select('item_id').eq('user_id', uid),
      ]);

      if (!mounted) return;
      if (mgRes.data) setMinigames(mgRes.data as Minigame[]);
      const owned = new Set((invRes.data || []).map((r: any) => r.item_id));
      const allowed = ((catRes.data as CatalogItem[]) || []).filter(
        (i) => i.is_default || owned.has(i.id)
      );
      setUnlockedReactions(allowed);

      await refreshLobbyData(uid);

      // Canal Realtime do Lobby (DB changes + Signaling WebRTC + Broadcast fallback)
      const ch = supabase
        .channel(`lobby_room:${lobbyId}`, {
          config: { broadcast: { self: false } },
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'lobbies', filter: `id=eq.${lobbyId}` },
          () => refreshLobbyData(uid)
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'lobby_participants',
            filter: `lobby_id=eq.${lobbyId}`,
          },
          () => refreshLobbyData(uid)
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'lobby_messages',
            filter: `lobby_id=eq.${lobbyId}`,
          },
          (payload) => {
            const msg = payload.new as LobbyMessage;
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'lobby_messages',
            filter: `lobby_id=eq.${lobbyId}`,
          },
          () => {
            // Quando a partida termina, o banco apaga todo o chat do lobby
            setMessages([]);
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'lobby_votes',
            filter: `lobby_id=eq.${lobbyId}`,
          },
          () => refreshLobbyData(uid)
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'lobby_pokes',
            filter: `lobby_id=eq.${lobbyId}`,
          },
          (payload) => {
            const pk = payload.new as LobbyPoke;
            const sender = participantsRef.current.find((p) => p.user_id === pk.sender_id)?.profile;
            const target = pk.target_id
              ? participantsRef.current.find((p) => p.user_id === pk.target_id)?.profile
              : null;
            if (sender) {
              setActivePoke({ id: pk.id, itemId: pk.item_id, sender, target });
              setTimeout(() => {
                setActivePoke((curr) => (curr?.id === pk.id ? null : curr));
              }, 4000);
            }
          }
        )
        .subscribe();

      channelRef.current = ch;
    }

    init();

    return () => {
      mounted = false;
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobbyId]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.user_id === me?.id),
    [participants, me?.id]
  );
  const isHost = Boolean(lobby && me && lobby.host_id === me.id);
  const isWaitingNextRound = myParticipant?.role === 'waiting_next_round';

  async function handleLeave() {
    const supabase = getSupabase();
    await supabase.rpc('leave_lobby', { p_lobby_id: lobbyId });
    router.replace('/home');
  }

  async function handleSendLobbyMsg(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim() || !me) return;
    const supabase = getSupabase();
    const { error } = await supabase.from('lobby_messages').insert({
      lobby_id: lobbyId,
      user_id: me.id,
      content: chatText.trim(),
    });
    if (!error) setChatText('');
  }

  async function handleSendPrivateMsg(e: React.FormEvent) {
    e.preventDefault();
    if (!dmTarget || !dmText.trim() || !me) return;
    const supabase = getSupabase();
    const { error } = await supabase.from('direct_messages').insert({
      sender_id: me.id,
      receiver_id: dmTarget.id,
      content: dmText.trim(),
    });
    if (error) {
      setDmFeedback(error.message);
    } else {
      setDmText('');
      setDmFeedback('Mensagem privada enviada (histórico de 7 dias).');
      setTimeout(() => {
        setDmTarget(null);
        setDmFeedback(null);
      }, 1200);
    }
  }

  async function handleSendReaction(item: CatalogItem) {
    if (!me) return;
    const supabase = getSupabase();
    let targetId: string | null = null;

    if (item.category === 'poke') {
      const others = participants.filter((p) => p.user_id !== me.id);
      targetId = pokeTargetId || others[0]?.user_id || me.id;
    }

    await supabase.from('lobby_pokes').insert({
      lobby_id: lobbyId,
      sender_id: me.id,
      target_id: targetId,
      item_id: item.id,
    });
  }

  async function rpcAction(fn: string, args: Record<string, any> = {}) {
    const supabase = getSupabase();
    const { error } = await supabase.rpc(fn, { p_lobby_id: lobbyId, ...args });
    if (error) alert(error.message);
  }

  if (!lobby || !me) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center text-sm text-zinc-400">
        Conectando à sala...
      </div>
    );
  }

  const currentMinigame = minigames.find((m) => m.id === lobby.current_minigame_id);

  return (
    <div className="min-h-[100dvh] max-w-7xl mx-auto p-3 sm:p-4 space-y-3">
      {/* TOP BAR */}
      <header className="bg-brand-panel border border-brand-border rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            onClick={handleLeave}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300"
            title="Sair da sala"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="font-black text-sm sm:text-base flex items-center gap-2">
              {lobby.name}
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(lobby.code);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-brand-border text-violet-300 flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> {copiedCode ? 'Copiado!' : lobby.code}
              </button>
            </div>
            <div className="text-[11px] text-zinc-400">
              {participants.length}/{lobby.max_players} jogadores • Rodada {lobby.current_round}/
              {lobby.total_rounds} • {lobby.status === 'waiting' ? 'Aguardando' : 'Em Partida'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {lobby.status === 'waiting' && isHost && (
            <button
              onClick={() => rpcAction('start_next_round')}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" /> Iniciar Partida
            </button>
          )}
        </div>
      </header>

      {/* AVISO LATE-JOIN */}
      {(lateJoinBanner || isWaitingNextRound) && (
        <div className="p-3 rounded-xl bg-amber-950/70 border border-amber-500/60 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {lateJoinBanner ||
              'Partida já em andamento. Você entrou na fila e participará automaticamente na próxima escolha de jogo.'}
          </span>
        </div>
      )}

      {/* AREA PRINCIPAL + CHAT DO LOBBY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* COLUNA PRINCIPAL (8 cols) */}
        <div className="lg:col-span-8 space-y-3">
          {/* ESTADO: WAITING (PALCO 3D DO LOBBY COM TODOS OS BONECOS) */}
          {lobby.status === 'waiting' && (
            <div className="bg-brand-panel border border-brand-border rounded-2xl overflow-hidden">
              <div className="h-72 sm:h-80 w-full bg-gradient-to-b from-indigo-950/60 to-[#0b0b12]">
                <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.5, 5.2], fov: 45 }}>
                  <ambientLight intensity={0.95} />
                  <directionalLight position={[4, 6, 4]} intensity={1.3} />
                  <pointLight position={[-4, 3, 2]} intensity={0.7} color="#a855f7" />
                  <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[3.8, 32]} />
                    <meshStandardMaterial color="#19192b" />
                  </mesh>
                  {participants.map((p, idx) => {
                    const spread =
                      participants.length > 1
                        ? (idx - (participants.length - 1) / 2) * 1.15
                        : 0;
                    return (
                      <ChibiAvatar3D
                        key={p.user_id}
                        config={p.profile?.avatar_config}
                        position={[spread, -0.35, 0]}
                        scale={0.85}
                      />
                    );
                  })}
                </Canvas>
              </div>

              {/* BARRA DE POKES E EMOTES (GRATIS PARA ENVIAR) */}
              <div className="p-3 border-t border-brand-border space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" /> Pokes e Emotes (envio grátis)
                  </span>
                  {participants.length > 1 && (
                    <select
                      value={pokeTargetId}
                      onChange={(e) => setPokeTargetId(e.target.value)}
                      className="px-2 py-1 rounded bg-zinc-900 border border-brand-border text-xs"
                    >
                      <option value="">Alvo do Poke (automático)</option>
                      {participants
                        .filter((p) => p.user_id !== me.id)
                        .map((p) => (
                          <option key={p.user_id} value={p.user_id}>
                            {p.profile?.username}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unlockedReactions.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleSendReaction(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-brand-accent/80 border border-brand-border text-xs font-medium transition"
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ESTADO: VOTING ou INTRO (COM BADGES PARA PROVOCACAO) */}
          {(lobby.status === 'voting' || lobby.status === 'intro') && (
            <VotePhase
              lobby={lobby}
              participants={participants}
              minigames={minigames}
              allStats={allStats}
              votes={votes}
              currentUserId={me.id}
              isHost={isHost}
              onCastVote={(mgId) => rpcAction('cast_vote', { p_minigame_id: mgId })}
              onLockVote={() => rpcAction('lock_vote_to_intro')}
              onBeginGame={() => rpcAction('begin_minigame')}
              onQuickEmote={(itemId) => {
                const found = unlockedReactions.find((i) => i.id === itemId);
                if (found) handleSendReaction(found);
              }}
            />
          )}

          {/* ESTADO: PLAYING (MINIGAME 3D PC + CELULAR) */}
          {lobby.status === 'playing' && channelRef.current && (
            <TargetRushMinigame
              minigameId={lobby.current_minigame_id || 'tiro_ao_alvo'}
              durationSec={currentMinigame?.duration_sec || 30}
              channel={channelRef.current}
              currentUserId={me.id}
              hostId={lobby.host_id}
              participants={participants}
              isSpectator={isWaitingNextRound}
              onFinishRound={(scores) =>
                rpcAction('finish_round', { p_round_scores: scores })
              }
            />
          )}

          {/* ESTADO: PLACAR PARCIAL DA RODADA */}
          {lobby.status === 'round_results' && (
            <div className="bg-brand-panel border border-brand-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-black">Placar após a Rodada {lobby.current_round}</h2>
                  <p className="text-xs text-zinc-400">
                    XP individual da badge de {currentMinigame?.name} já creditado!
                  </p>
                </div>
                {isHost && (
                  <button
                    onClick={() => rpcAction('start_next_round')}
                    className="px-4 py-2 rounded-xl bg-brand-accent hover:bg-violet-500 text-xs font-bold"
                  >
                    Próxima Rodada
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {[...participants]
                  .filter((p) => p.role === 'active')
                  .sort((a, b) => b.score - a.score)
                  .map((p, idx) => (
                    <div
                      key={p.user_id}
                      className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/80 border border-zinc-800"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-black text-amber-400 w-6">#{idx + 1}</span>
                        <span className="font-bold text-sm">{p.profile?.username}</span>
                      </div>
                      <div className="text-right">
                        <div className="font-black text-sm">{p.score} pts</div>
                        <div className="text-[11px] text-emerald-400">
                          +{p.last_round_points} na rodada
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* ESTADO: PODIO FINAL (MOEDAS SO TOP 3 + XP PARA TODOS + CHAT APAGADO) */}
          {lobby.status === 'podium' && (
            <div className="bg-brand-panel border border-amber-500/50 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-black flex items-center gap-2 text-amber-300">
                    <Trophy className="w-6 h-6" /> Pódio Final
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Moedas entregues ao Top 3 • XP Global para todos • Histórico do chat do lobby apagado.
                  </p>
                </div>
                {isHost && (
                  <button
                    onClick={() => rpcAction('reset_lobby_to_waiting')}
                    className="px-4 py-2 rounded-xl bg-brand-accent hover:bg-violet-500 text-xs font-bold"
                  >
                    Jogar Novamente
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {(lobby.last_match_summary || []).map((row) => (
                  <div
                    key={row.user_id}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      row.rank <= 3
                        ? 'bg-amber-950/30 border-amber-500/40'
                        : 'bg-zinc-900/70 border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-black text-lg w-7 text-amber-400">#{row.rank}</span>
                      <div>
                        <div className="font-bold text-sm">{row.username}</div>
                        <div className="text-[11px] text-zinc-400">
                          {row.score} pts • Novo Lv. {row.new_level}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-bold">
                      <span className="text-violet-300">+{row.xp_earned} XP</span>
                      <span
                        className={`flex items-center gap-1 ${
                          row.coins_earned > 0 ? 'text-amber-300' : 'text-zinc-500'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" /> +{row.coins_earned}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LISTA DE JOGADORES NO LOBBY (CLIQUE PARA VER CARTAO / ADD AMIGO / DM) */}
          <div className="bg-brand-panel border border-brand-border rounded-2xl p-3.5">
            <div className="text-xs font-semibold text-zinc-400 mb-2">
              Jogadores na Sala (clique para ver Cartão de Perfil e Badges)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {participants.map((p) => (
                <button
                  key={p.user_id}
                  onClick={() => p.profile && setInspectProfile(p.profile)}
                  className="p-2.5 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-left flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate flex items-center gap-1">
                      {p.user_id === lobby.host_id && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      {p.profile?.username || '...'}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      Lv.{p.profile?.global_level ?? 1} •{' '}
                      {p.role === 'waiting_next_round' ? 'Na fila' : `${p.score} pts`}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* CHAT EFEMERO DO LOBBY (4 cols) */}
        <aside className="lg:col-span-4 bg-brand-panel border border-brand-border rounded-2xl flex flex-col h-[460px] lg:h-[600px] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-brand-border flex items-center justify-between">
            <span className="font-bold text-xs flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-brand-accent" /> Chat do Lobby
            </span>
            <span className="text-[10px] text-zinc-400">Apagado ao fim da partida</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {messages.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center mt-8">
                Chat temporário da sala. As mensagens somem ao terminar a partida.
              </p>
            ) : (
              messages.map((m) => {
                const author =
                  participants.find((p) => p.user_id === m.user_id)?.profile?.username || 'Jogador';
                const mine = m.user_id === me.id;
                return (
                  <div key={m.id} className="text-xs">
                    <span className={`font-bold ${mine ? 'text-violet-300' : 'text-amber-300'}`}>
                      {author}:
                    </span>{' '}
                    <span className="text-zinc-200 break-words">{m.content}</span>
                  </div>
                );
              })
            )}
            <div ref={chatBottomRef} />
          </div>

          <form onSubmit={handleSendLobbyMsg} className="p-2.5 border-t border-brand-border flex gap-2">
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={300}
              placeholder="Mensagem no lobby..."
              className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-brand-border text-xs focus:outline-none focus:border-brand-accent"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-brand-accent hover:bg-violet-500"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </aside>
      </div>

      {/* OVERLAY DE POKE / EMOTE 3D */}
      <PokeOverlay scene={activePoke} />

      {/* MODAL CARTAO DE PERFIL */}
      {inspectProfile && (
        <PlayerCardModal
          profile={inspectProfile}
          currentUserId={me.id}
          minigames={minigames}
          onClose={() => setInspectProfile(null)}
          onOpenDM={(target) => setDmTarget(target)}
        />
      )}

      {/* MODAL RAPIDO DE MENSAGEM PRIVADA DENTRO DO LOBBY */}
      {dmTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendPrivateMsg}
            className="w-full max-w-sm bg-brand-panel border border-brand-border rounded-2xl p-4 space-y-3"
          >
            <div className="font-bold text-sm">Mensagem privada para {dmTarget.username}</div>
            <textarea
              value={dmText}
              onChange={(e) => setDmText(e.target.value)}
              rows={3}
              maxLength={500}
              required
              placeholder="Digite sua mensagem privada..."
              className="w-full p-2.5 rounded-lg bg-zinc-900 border border-brand-border text-sm"
            />
            {dmFeedback && <p className="text-xs text-emerald-300">{dmFeedback}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDmTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-brand-accent text-xs font-bold"
              >
                Enviar DM
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
