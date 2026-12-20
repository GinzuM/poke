'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Canvas, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Crown,
  Send,
  Play,
  Copy,
  Trophy,
  Coins,
  AlertTriangle,
  MessageSquare,
  X,
  Smile,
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
import { isGroupEmoteId, PEDESTAL_COLORS } from '@/lib/catalog';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { PlayerCardModal } from '@/components/profile/PlayerCardModal';
import { LobbyPlayerMenu } from '@/components/lobby/LobbyPlayerMenu';
import { VotePhase } from '@/components/lobby/VotePhase';
import { ActivePokeScene, PokeOverlay } from '@/components/lobby/PokeOverlay';
import { MinigameHost } from '@/components/game/MinigameHost';

function ResponsiveLobbyCamera({ count }: { count: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const spreadBonus = Math.max(0, count - 3) * 0.45;
    const camZ = (aspect < 1 ? 7.8 : 5.4) + spreadBonus;
    camera.position.set(0, 1.5, camZ);
    camera.lookAt(0, 0.45, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, count]);
  return null;
}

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

  const [chatOpen, setChatOpen] = useState(false);
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [emoteTab, setEmoteTab] = useState<'group' | 'solo'>('group');
  const [unreadLobbyMsgs, setUnreadLobbyMsgs] = useState(0);
  const [chatText, setChatText] = useState('');
  const [lateJoinBanner, setLateJoinBanner] = useState<string | null>(null);

  const [menuPlayer, setMenuPlayer] = useState<Profile | null>(null);
  const [inspectProfile, setInspectProfile] = useState<Profile | null>(null);
  const [dmTarget, setDmTarget] = useState<Profile | null>(null);
  const [dmText, setDmText] = useState('');
  const [dmFeedback, setDmFeedback] = useState<string | null>(null);
  const [activePoke, setActivePoke] = useState<ActivePokeScene | null>(null);
  const [bonkSelectOpen, setBonkSelectOpen] = useState(false);
  const [bonkTargetIds, setBonkTargetIds] = useState<Set<string>>(new Set());
  const [copiedCode, setCopiedCode] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatOpenRef = useRef(false);
  chatOpenRef.current = chatOpen;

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

    const loadedParts = ((partRes.data as any[]) || []).map((r) => ({
      ...r,
      profile: r.profile as Profile,
    })) as LobbyParticipant[];

    setLobby(lobRes.data as Lobby);
    setParticipants(loadedParts);
    setMessages((msgRes.data as LobbyMessage[]) || []);
    setVotes((voteRes.data as LobbyVote[]) || []);

    const userIds = loadedParts.map((p) => p.user_id);
    if (userIds.length > 0) {
      const { data: statsData } = await supabase
        .from('user_minigame_stats')
        .select('*')
        .in('user_id', userIds);
      if (statsData) setAllStats(statsData as MinigameStat[]);
    }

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
            'A partida já começou! Você entrará automaticamente na próxima escolha de jogo.'
          );
        }
      }

      const [mgRes, catRes, invRes] = await Promise.all([
        supabase.from('minigames').select('*').eq('is_active', true),
        supabase.from('catalog_items').select('*').in('category', ['poke', 'emote', 'group_emote']),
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

      const ch = supabase
        .channel(`lobby_room:${lobbyId}`, { config: { broadcast: { self: false } } })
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
            if (!chatOpenRef.current && msg.user_id !== uid) {
              setUnreadLobbyMsgs((n) => n + 1);
            }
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
          () => setMessages([])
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
              if (pk.item_id === 'group_bonk' && target) {
                // Uma linha por alvo escolhido: junta todas na mesma cena,
                // sem reiniciar a animacao de quem ja tomou o martelao.
                setActivePoke((curr) => {
                  if (
                    curr &&
                    curr.itemId === 'group_bonk' &&
                    curr.sender.id === sender.id &&
                    curr.targetIds &&
                    !curr.targetIds.includes(target.id)
                  ) {
                    return {
                      ...curr,
                      targetIds: [...curr.targetIds, target.id],
                      groupMembers: [...(curr.groupMembers || []), target],
                    };
                  }
                  return {
                    id: pk.id,
                    itemId: pk.item_id,
                    sender,
                    target: null,
                    targetIds: [target.id],
                    groupMembers: [target],
                  };
                });
                setTimeout(() => {
                  setActivePoke((curr) =>
                    curr?.itemId === 'group_bonk' && curr.sender.id === sender.id
                      ? null
                      : curr
                  );
                }, 4500);
                return;
              }
              const groupMembers = isGroupEmoteId(pk.item_id)
                ? participantsRef.current
                    .map((p) => p.profile)
                    .filter((pr): pr is Profile => Boolean(pr))
                : undefined;
              setActivePoke({ id: pk.id, itemId: pk.item_id, sender, target, groupMembers });
              setTimeout(() => {
                setActivePoke((curr) => (curr?.id === pk.id ? null : curr));
              }, 4500);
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
    if (chatOpen) {
      setUnreadLobbyMsgs(0);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatOpen, messages.length]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.user_id === me?.id),
    [participants, me?.id]
  );
  const isHost = Boolean(lobby && me && lobby.host_id === me.id);
  const isWaitingNextRound = myParticipant?.role === 'waiting_next_round';

  const unlockedPokes = useMemo(
    () => unlockedReactions.filter((i) => i.category === 'poke'),
    [unlockedReactions]
  );
  const unlockedEmotes = useMemo(
    () => unlockedReactions.filter((i) => i.category === 'emote'),
    [unlockedReactions]
  );
  const unlockedGroupEmotes = useMemo(
    () => unlockedReactions.filter((i) => i.category === 'group_emote'),
    [unlockedReactions]
  );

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
      setDmFeedback('DM enviada!');
      setTimeout(() => {
        setDmTarget(null);
        setDmFeedback(null);
      }, 1000);
    }
  }

  async function handleSendPoke(item: CatalogItem, targetId: string | null) {
    if (!me) return;
    const supabase = getSupabase();
    await supabase.from('lobby_pokes').insert({
      lobby_id: lobbyId,
      sender_id: me.id,
      target_id: targetId,
      item_id: item.id,
    });
  }

  // Bonk Coletivo: uma linha em lobby_pokes por alvo escolhido
  async function handleSendGroupBonk(item: CatalogItem, targetIds: string[]) {
    if (!me || targetIds.length === 0) return;
    const supabase = getSupabase();
    await supabase.from('lobby_pokes').insert(
      targetIds.map((targetId) => ({
        lobby_id: lobbyId,
        sender_id: me.id,
        target_id: targetId,
        item_id: item.id,
      }))
    );
  }

  async function rpcAction(fn: string, args: Record<string, any> = {}) {
    const supabase = getSupabase();
    const { error } = await supabase.rpc(fn, { p_lobby_id: lobbyId, ...args });
    if (error) alert(error.message);
  }

  if (!lobby || !me) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-xs font-bold text-zinc-400">
        Entrando na sala...
      </div>
    );
  }

  const currentMinigame = minigames.find((m) => m.id === lobby.current_minigame_id);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#090914] flex flex-col select-none">
      {/* TOP BAR ARCADE (ZERO SOBREPOSICAO) */}
      <header
        className="bp-topbar relative z-20 px-3 py-2 flex items-center justify-between gap-2 shrink-0"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={handleLeave}
            className="bp-icon-btn arcade-glass min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-200 hover:border-red-400/50 shrink-0"
            title="Sair"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="arcade-glass rounded-full px-3 py-1.5 flex items-center gap-2 min-w-0">
            <span className="font-black text-xs sm:text-sm truncate">{lobby.name}</span>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(lobby.code);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1500);
              }}
              className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-violet-600/30 border border-violet-400/40 text-violet-200 flex items-center gap-1 shrink-0"
            >
              <Copy className="w-2.5 h-2.5" /> {copiedCode ? 'OK' : `#${lobby.code}`}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex arcade-glass rounded-full px-3 py-1.5 text-[11px] font-bold text-zinc-300 items-center gap-2">
            <span>
              {participants.length}/{lobby.max_players}P
            </span>
            <span className="text-zinc-600">•</span>
            <span>
              R {lobby.current_round}/{lobby.total_rounds}
            </span>
          </div>

          {lobby.status === 'waiting' && isHost && (
            <button
              onClick={() => rpcAction('start_next_round')}
              className="bp-icon-btn px-4 min-h-[44px] rounded-xl arcade-btn-emerald text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Iniciar
            </button>
          )}
        </div>
      </header>

      {/* AVISO LATE-JOIN */}
      {(lateJoinBanner || isWaitingNextRound) && (
        <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-xl bg-amber-950/80 border border-amber-400/50 text-[11px] text-amber-200 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {lateJoinBanner ||
              'Partida em andamento — você entra na próxima escolha de jogo.'}
          </span>
        </div>
      )}

      {/* AREA CENTRAL (PREENCHE A TELA INTEIRA) */}
      <div className="bp-stage-wrap relative flex-1 min-h-0 px-3 pb-3">
        {/* 1. PALCO 3D DE ESPERA (CLIQUE DIRETO NO BONECO OU NAMETAG) */}
        {lobby.status === 'waiting' && (
          <div className="relative w-full h-full rounded-2xl overflow-hidden border border-violet-500/20 bg-[radial-gradient(circle_at_50%_35%,#1d1742_0%,#090914_75%)]">
            <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.5, 5.6], fov: 44 }}>
              <ResponsiveLobbyCamera count={participants.length} />
              <hemisphereLight args={['#fff2e0', '#352459', 0.95]} />
              <directionalLight position={[4, 7, 5]} intensity={1.3} />
              <pointLight position={[-5, 3, -3]} intensity={1.0} color="#ff6b9d" />
              <pointLight position={[5, 2.5, -3]} intensity={0.85} color="#5ec8ff" />
              <gridHelper args={[26, 26, '#2d235a', '#15142b']} position={[0, -0.45, 0]} />

              {participants.map((p, idx) => {
                const n = participants.length;
                const norm = n > 1 ? idx / (n - 1) - 0.5 : 0;
                const x = norm * Math.min(4.8, (n - 1) * 1.25);
                const z = Math.abs(norm) * 0.85;
                const rotY = -norm * 0.4;
                const ringColor = PEDESTAL_COLORS[idx % PEDESTAL_COLORS.length];

                // Anima diretamente no palco (emote em grupo anima TODOS da sala juntos!)
                const isBonkColetivo = activePoke?.itemId === 'group_bonk';
                const isActiveGroup = Boolean(activePoke && isGroupEmoteId(activePoke.itemId));
                const bonkOrder = isBonkColetivo
                  ? (activePoke?.targetIds || []).indexOf(p.user_id)
                  : -1;
                const pokeRole: 'sender' | 'target' | 'group' | undefined = isBonkColetivo
                  ? activePoke?.sender.id === p.user_id
                    ? 'sender'
                    : bonkOrder >= 0
                    ? 'group'
                    : undefined
                  : isActiveGroup
                  ? 'group'
                  : activePoke?.sender.id === p.user_id
                  ? 'sender'
                  : activePoke?.target?.id === p.user_id
                  ? 'target'
                  : undefined;
                const animId = pokeRole ? activePoke?.itemId ?? null : null;

                return (
                  <group key={p.user_id} position={[x, -0.4, z]} rotation={[0, rotY, 0]}>
                    {/* Pedestal neon individual */}
                    <mesh position={[0, -0.02, 0]}>
                      <cylinderGeometry args={[0.56, 0.62, 0.07, 28]} />
                      <meshStandardMaterial color="#16162b" />
                    </mesh>
                    <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
                      <torusGeometry args={[0.55, 0.025, 10, 32]} />
                      <meshBasicMaterial color={ringColor} />
                    </mesh>

                    {/* Boneco clicavel */}
                    <ChibiAvatar3D
                      config={p.profile?.avatar_config}
                      position={[0, 0.02, 0]}
                      scale={0.84}
                      pokeAnimation={animId}
                      pokeRole={pokeRole || 'sender'}
                      groupIndex={isBonkColetivo && bonkOrder >= 0 ? bonkOrder : idx}
                      onClick={() => p.profile && (p.user_id === me.id ? setInspectProfile(p.profile) : setMenuPlayer(p.profile))}
                    />

                    {/* Nametag flutuante clicavel (oculta quando modal/menu esta aberto) */}
                    {p.profile && !menuPlayer && !inspectProfile && !dmTarget && (
                      <Html position={[0, 1.56, 0]} center distanceFactor={6.5} zIndexRange={[10, 0]}>
                        <button
                          type="button"
                          onClick={() => p.profile && (p.user_id === me.id ? setInspectProfile(p.profile) : setMenuPlayer(p.profile))}
                          className="px-2.5 py-1 rounded-full bg-[#121224]/90 hover:bg-violet-600 border border-white/20 text-[11px] font-black text-white whitespace-nowrap flex items-center gap-1.5 shadow-lg transition"
                        >
                          {p.user_id === lobby.host_id && (
                            <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                          )}
                          <span>{p.profile.username}</span>
                          <span className="text-[10px] px-1.5 rounded bg-violet-500/40 text-violet-200">
                            {p.profile.global_level}
                          </span>
                        </button>
                      </Html>
                    )}
                  </group>
                );
              })}
            </Canvas>

            {/* Dica sutil no topo do palco */}
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 max-w-[calc(100%-1rem)] truncate px-3 py-1 rounded-full bg-black/55 border border-white/10 text-[10px] font-semibold text-zinc-300 pointer-events-none">
              Toque em um jogador para ver Cartão ou mandar Poke
            </div>

            {/* Bandeja de Emotes (Grupo 2+ e Solo) no canto inferior direito */}
            <div className="bp-emote-tray absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
              {emotesOpen && (
                <div className="bp-emote-panel arcade-glass rounded-2xl p-2.5 w-[min(18rem,calc(100vw-1.5rem))] sm:w-72 max-h-[62dvh] overflow-y-auto game-scroll border border-violet-400/40 space-y-2">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-black/45 text-[11px] font-black">
                    <button
                      type="button"
                      onClick={() => setEmoteTab('group')}
                      className={`py-1.5 rounded-lg transition ${
                        emoteTab === 'group' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400'
                      }`}
                    >
                      Grupo 2+ ({unlockedGroupEmotes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmoteTab('solo')}
                      className={`py-1.5 rounded-lg transition ${
                        emoteTab === 'solo' ? 'bg-violet-600 text-white' : 'text-zinc-400'
                      }`}
                    >
                      Solo ({unlockedEmotes.length})
                    </button>
                  </div>

                  <div className="bp-emote-list game-scroll max-h-44 overflow-y-auto grid grid-cols-2 gap-1.5 pr-0.5">
                    {(emoteTab === 'group' ? unlockedGroupEmotes : unlockedEmotes).map((em) => (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => {
                          if (em.id === 'group_bonk') {
                            setBonkTargetIds(new Set());
                            setBonkSelectOpen(true);
                            setEmotesOpen(false);
                          } else {
                            handleSendPoke(em, null);
                            setEmotesOpen(false);
                          }
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold text-left truncate transition ${
                          emoteTab === 'group'
                            ? 'bg-amber-500/15 hover:bg-amber-500 hover:text-zinc-950 border-amber-400/35'
                            : 'bg-white/10 hover:bg-violet-600 border-white/10'
                        }`}
                      >
                        {em.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setEmotesOpen((o) => !o)}
                className={`arcade-glass px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                  emotesOpen
                    ? 'border-amber-400 bg-violet-600/40 text-white'
                    : 'hover:border-violet-400'
                }`}
              >
                <Smile className="w-4 h-4 text-amber-300" />
                Emotes ({unlockedGroupEmotes.length + unlockedEmotes.length})
              </button>
            </div>
          </div>
        )}

        {/* 2. VOTACAO OU PROVOCACAO */}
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
              if (found) handleSendPoke(found, null);
            }}
          />
        )}

        {/* 3. MINIGAME 3D */}
        {lobby.status === 'playing' && channelRef.current && (
          <MinigameHost
            minigameId={lobby.current_minigame_id || 'tiro_ao_alvo'}
            durationSec={currentMinigame?.duration_sec || 30}
            channel={channelRef.current}
            currentUserId={me.id}
            hostId={lobby.host_id}
            participants={participants}
            isSpectator={isWaitingNextRound}
            onFinishRound={(scores) => rpcAction('finish_round', { p_round_scores: scores })}
          />
        )}

        {/* 4. PLACAR PARCIAL */}
        {lobby.status === 'round_results' && (
          <div className="bp-results game-scroll arcade-glass rounded-2xl p-4 h-full min-h-0 flex flex-col justify-between overflow-y-auto overscroll-contain touch-pan-y">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black">Placar — Rodada {lobby.current_round}</h2>
                <p className="text-[11px] text-zinc-400">
                  XP da badge de {currentMinigame?.name} creditado!
                </p>
              </div>
              {isHost && (
                <button
                  onClick={() => rpcAction('start_next_round')}
                  className="px-4 py-2 rounded-xl arcade-btn-violet text-xs font-black"
                >
                  Próxima Rodada
                </button>
              )}
            </div>

            <div className="space-y-2 my-3 flex-1">
              {[...participants]
                .filter((p) => p.role === 'active')
                .sort((a, b) => b.score - a.score)
                .map((p, idx) => (
                  <button
                    key={p.user_id}
                    onClick={() => p.profile && setInspectProfile(p.profile)}
                    className="bp-result-row w-full flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-black text-amber-400 w-6">#{idx + 1}</span>
                      <span className="font-bold text-sm">{p.profile?.username}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-sm">{p.score} pts</div>
                      <div className="text-[10px] text-emerald-400">+{p.last_round_points}</div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* 5. PODIO FINAL */}
        {lobby.status === 'podium' && (
          <div className="bp-results game-scroll arcade-glass rounded-2xl p-4 h-full min-h-0 flex flex-col justify-between border-amber-400/50 overflow-y-auto overscroll-contain touch-pan-y">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black flex items-center gap-2 text-amber-300">
                  <Trophy className="w-5 h-5" /> Pódio Final
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Moedas para o Top 3 • XP Global para todos • Chat do lobby limpo
                </p>
              </div>
              {isHost && (
                <button
                  onClick={() => rpcAction('reset_lobby_to_waiting')}
                  className="px-4 py-2 rounded-xl arcade-btn-gold text-xs font-black"
                >
                  Jogar Novamente
                </button>
              )}
            </div>

            <div className="space-y-2 my-3 flex-1">
              {(lobby.last_match_summary || []).map((row) => (
                <div
                  key={row.user_id}
                  className={`bp-result-row flex items-center justify-between p-3 rounded-xl border ${
                    row.rank <= 3
                      ? 'bg-amber-500/15 border-amber-400/45'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-black text-lg w-7 text-amber-400">#{row.rank}</span>
                    <div>
                      <div className="font-black text-sm">{row.username}</div>
                      <div className="text-[10px] text-zinc-400">
                        {row.score} pts • Lv.{row.new_level}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-black">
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

        {/* BOTAO + DRAWER RETRATIL DO CHAT EFEMERO DO LOBBY */}
        {lobby.status !== 'playing' && (
          <div className="bp-chat-btn absolute bottom-5 left-5 z-30">
            {!chatOpen ? (
              <button
                onClick={() => setChatOpen(true)}
                className="relative arcade-glass px-3.5 py-2.5 rounded-xl hover:border-violet-400 text-xs font-black flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4 text-violet-300" />
                Chat
                {unreadLobbyMsgs > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px]">
                    {unreadLobbyMsgs}
                  </span>
                )}
              </button>
            ) : (
              <div className="bp-lobby-chat arcade-glass w-72 sm:w-80 h-64 rounded-2xl flex flex-col overflow-hidden">
                <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between text-[11px]">
                  <span className="font-black uppercase text-violet-300">Chat da Sala</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-zinc-400">Apaga ao fim</span>
                    <button
                      onClick={() => setChatOpen(false)}
                      className="p-1 rounded bg-white/5 hover:bg-white/15"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="game-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-2.5 space-y-1.5">
                  {messages.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 text-center mt-6">
                      Sem mensagens ainda.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const author =
                        participants.find((p) => p.user_id === m.user_id)?.profile?.username || '...';
                      return (
                        <div key={m.id} className="text-xs leading-snug">
                          <span
                            className={`font-black ${
                              m.user_id === me.id ? 'text-violet-300' : 'text-amber-300'
                            }`}
                          >
                            {author}:
                          </span>{' '}
                          <span className="text-zinc-200 break-words">{m.content}</span>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>

                <form onSubmit={handleSendLobbyMsg} className="p-2 border-t border-white/10 flex gap-1.5">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={300}
                    placeholder="Falar na sala..."
                    className="flex-1 px-2.5 py-1.5 rounded-full bg-black/45 border border-white/10 text-xs focus:outline-none focus:border-violet-400"
                  />
                  <button
                    type="submit"
                    className="w-8 h-8 rounded-full arcade-btn-violet flex items-center justify-center shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>

      {/* OVERLAY DE POKE 3D */}
            {bonkSelectOpen && (
        <div className="bp-modal-wrap fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bp-modal game-scroll arcade-glass rounded-2xl w-full max-w-xs max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain border border-amber-400/50 p-4 space-y-3">
            <div className="text-center space-y-1">
              <div className="text-base font-black">🔨 Bonk Coletivo!</div>
              <p className="text-[11px] text-zinc-400">
                Escolha quem vai tomar o martelão. Pode marcar vários!
              </p>
            </div>

            <div className="bp-bonk-list game-scroll space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {participants
                .filter((p) => p.user_id !== me.id && p.profile)
                .map((p) => {
                  const checked = bonkTargetIds.has(p.user_id);
                  return (
                    <button
                      key={p.user_id}
                      type="button"
                      onClick={() =>
                        setBonkTargetIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(p.user_id)) next.delete(p.user_id);
                          else next.add(p.user_id);
                          return next;
                        })
                      }
                      className={`w-full px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-left transition ${
                        checked
                          ? 'border-amber-400 bg-amber-500/20'
                          : 'border-white/10 bg-white/5 hover:border-white/25'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center text-[11px] font-black shrink-0 ${
                          checked
                            ? 'bg-amber-400 border-amber-300 text-zinc-950'
                            : 'border-white/30 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <span className="text-xs font-bold truncate">{p.profile!.username}</span>
                      <span className="ml-auto text-[10px] font-black px-1.5 py-0.5 rounded bg-violet-500/40 text-violet-200 shrink-0">
                        LV {p.profile!.global_level}
                      </span>
                    </button>
                  );
                })}
              {participants.filter((p) => p.user_id !== me.id).length === 0 && (
                <p className="text-[11px] text-center text-zinc-400 py-2">
                  Ninguém mais na sala ainda.
                </p>
              )}
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setBonkTargetIds(
                    new Set(
                      participants.filter((p) => p.user_id !== me.id).map((p) => p.user_id)
                    )
                  )
                }
                className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold"
              >
                Marcar todos
              </button>
              <button
                type="button"
                onClick={() => setBonkTargetIds(new Set())}
                className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold"
              >
                Limpar
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBonkSelectOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={bonkTargetIds.size === 0}
                onClick={() => {
                  const item = unlockedGroupEmotes.find((i) => i.id === 'group_bonk');
                  if (item) handleSendGroupBonk(item, Array.from(bonkTargetIds));
                  setBonkSelectOpen(false);
                }}
                className="flex-[2] py-2.5 rounded-xl arcade-btn-gold text-xs font-black disabled:opacity-40"
              >
                🔨 Bonk neles! ({bonkTargetIds.size})
              </button>
            </div>
          </div>
        </div>
      )}

      <PokeOverlay scene={activePoke} />

      {/* MENU AO CLICAR DIRETO EM UM JOGADOR NO LOBBY */}
      {menuPlayer && (
        <LobbyPlayerMenu
          target={menuPlayer}
          currentUserId={me.id}
          pokes={unlockedPokes}
          onClose={() => setMenuPlayer(null)}
          onViewCard={(p) => setInspectProfile(p)}
          onOpenDM={(p) => setDmTarget(p)}
          onSendPoke={(item, targetId) => handleSendPoke(item, targetId)}
        />
      )}

      {/* MODAL CARTAO DE PERFIL (somente leitura dentro do lobby) */}
      {inspectProfile && (
        <PlayerCardModal
          profile={inspectProfile}
          currentUserId={me.id}
          minigames={minigames}
          allowEditUsername={false}
          onClose={() => setInspectProfile(null)}
          onOpenDM={(target) => setDmTarget(target)}
        />
      )}

      {/* MODAL RAPIDO DE DM DENTRO DO LOBBY */}
      {dmTarget && (
        <div className="bp-modal-wrap fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendPrivateMsg}
            className="bp-modal game-scroll w-full max-w-xs max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain arcade-glass rounded-2xl p-4 space-y-3"
          >
            <div className="font-black text-sm">Privado para {dmTarget.username}</div>
            <textarea
              value={dmText}
              onChange={(e) => setDmText(e.target.value)}
              rows={3}
              maxLength={500}
              required
              placeholder="Mensagem privada (histórico 7d)..."
              className="w-full p-2.5 rounded-xl bg-black/45 border border-white/10 text-xs focus:outline-none focus:border-violet-400"
            />
            {dmFeedback && <p className="text-xs text-emerald-300 font-semibold">{dmFeedback}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDmTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold"
              >
                Fechar
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-xl arcade-btn-violet text-xs font-black">
                Enviar
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
