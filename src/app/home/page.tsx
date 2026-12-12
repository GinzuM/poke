'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Gamepad2,
  User,
  Palette,
  ShoppingBag,
  Users,
  MessageSquare,
  LogOut,
  Coins,
  Trophy,
  Check,
} from 'lucide-react';
import { CatalogItem, Friendship, Minigame, MinigameStat, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';
import { getBadgeTier } from '@/lib/levels';
import { AvatarEditor } from '@/components/avatar/AvatarEditor';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';
import { ShopPanel } from '@/components/social/ShopPanel';
import { FriendsPanel } from '@/components/social/FriendsPanel';
import { DirectChatPanel } from '@/components/social/DirectChatPanel';
import { LobbyBrowser } from '@/components/lobby/LobbyBrowser';
import { PlayerCardModal } from '@/components/profile/PlayerCardModal';

type HomeTab = 'play' | 'profile' | 'avatar' | 'shop' | 'friends' | 'chat';

export default function HomePage() {
  const router = useRouter();
  const [tab, setTab] = useState<HomeTab>('play');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [minigames, setMinigames] = useState<Minigame[]>([]);
  const [myStats, setMyStats] = useState<MinigameStat[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  // Nickname edit
  const [nickInput, setNickInput] = useState('');
  const [nickMsg, setNickMsg] = useState<string | null>(null);

  // Modais / Chat ativo
  const [inspectProfile, setInspectProfile] = useState<Profile | null>(null);
  const [activeDmPeer, setActiveDmPeer] = useState<Profile | null>(null);

  async function loadAll() {
    const supabase = getSupabase();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.replace('/');
      return;
    }

    const uid = session.user.id;
    const [profRes, catRes, invRes, mgRes, statRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).single(),
      supabase.from('catalog_items').select('*').order('price_coins', { ascending: true }),
      supabase.from('user_inventory').select('item_id').eq('user_id', uid),
      supabase.from('minigames').select('*').eq('is_active', true),
      supabase.from('user_minigame_stats').select('*').eq('user_id', uid),
    ]);

    if (profRes.data) {
      const p = profRes.data as Profile;
      setProfile(p);
      setNickInput(p.username);
    }
    if (catRes.data) setCatalog(catRes.data as CatalogItem[]);
    if (invRes.data) setOwnedIds(new Set(invRes.data.map((r: any) => r.item_id)));
    if (mgRes.data) setMinigames(mgRes.data as Minigame[]);
    if (statRes.data) setMyStats(statRes.data as MinigameStat[]);

    await loadFriendships(uid);
  }

  async function loadFriendships(uid: string) {
    const supabase = getSupabase();
    const { data: rows } = await supabase
      .from('friendships')
      .select('*')
      .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`);

    if (!rows || rows.length === 0) {
      setFriendships([]);
      return;
    }

    const otherIds = rows.map((r: any) => (r.requester_id === uid ? r.addressee_id : r.requester_id));
    const { data: otherProfiles } = await supabase
      .from('profiles')
      .select('*')
      .in('id', otherIds);

    const profMap = new Map((otherProfiles || []).map((p: any) => [p.id, p as Profile]));
    setFriendships(
      rows.map((r: any) => ({
        ...r,
        other_profile: profMap.get(r.requester_id === uid ? r.addressee_id : r.requester_id),
      }))
    );
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Presence global para marcar amigos online em tempo real
  useEffect(() => {
    if (!profile) return;
    const supabase = getSupabase();
    const channel = supabase.channel('global_presence', {
      config: { presence: { key: profile.id } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        setOnlineUserIds(new Set(Object.keys(state)));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: profile.id, username: profile.username });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, profile?.username]);

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((f) => f.status === 'accepted' && f.other_profile)
        .map((f) => f.other_profile!),
    [friendships]
  );

  const friendIdSet = useMemo(() => new Set(acceptedFriends.map((f) => f.id)), [acceptedFriends]);

  async function handleSaveNick(e: React.FormEvent) {
    e.preventDefault();
    setNickMsg(null);
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc('update_username', { p_username: nickInput });
    if (error) {
      setNickMsg(error.message);
    } else if (profile) {
      setProfile({ ...profile, username: data.username, username_customized: true });
      setNickMsg('Apelido atualizado.');
    }
  }

  async function handleLogout() {
    const supabase = getSupabase();
    await supabase.auth.signOut();
    router.replace('/');
  }

  if (!profile) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center text-sm text-zinc-400">
        Carregando seu perfil...
      </div>
    );
  }

  const navItems: { id: HomeTab; label: string; icon: React.ReactNode }[] = [
    { id: 'play', label: 'Salas', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'profile', label: 'Perfil', icon: <User className="w-4 h-4" /> },
    { id: 'avatar', label: 'Avatar', icon: <Palette className="w-4 h-4" /> },
    { id: 'shop', label: 'Loja', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'friends', label: 'Amigos', icon: <Users className="w-4 h-4" /> },
    { id: 'chat', label: 'Chats', icon: <MessageSquare className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[100dvh] max-w-6xl mx-auto p-3 sm:p-5 space-y-4">
      {/* HEADER */}
      <header className="bg-brand-panel border border-brand-border rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <div className="font-black text-base flex items-center gap-2">
              {profile.username}
              <span className="text-xs px-2 py-0.5 rounded-full bg-brand-accent/20 text-violet-300 border border-brand-accent/40">
                Lv. {profile.global_level}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400">XP Global: {profile.global_xp}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-amber-950/60 border border-amber-500/40 text-amber-300 font-bold text-xs flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5" /> {profile.coins}
          </div>
          <button
            onClick={handleLogout}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white"
            title="Sair"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* AVISO PARA DEFINIR APELIDO NA PRIMEIRA VEZ */}
      {!profile.username_customized && (
        <form
          onSubmit={handleSaveNick}
          className="bg-violet-950/40 border border-brand-accent/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-xs text-violet-200">
            Defina seu apelido de perfil vinculado à conta:
          </span>
          <div className="flex gap-2">
            <input
              value={nickInput}
              onChange={(e) => setNickInput(e.target.value)}
              maxLength={20}
              className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-brand-border text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-brand-accent text-xs font-bold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Salvar
            </button>
          </div>
        </form>
      )}

      {/* NAVEGACAO */}
      <nav className="flex gap-1.5 overflow-x-auto pb-1">
        {navItems.map((n) => (
          <button
            key={n.id}
            onClick={() => setTab(n.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition ${
              tab === n.id
                ? 'bg-brand-accent text-white shadow-lg'
                : 'bg-brand-panel border border-brand-border text-zinc-400 hover:text-white'
            }`}
          >
            {n.icon} {n.label}
          </button>
        ))}
      </nav>

      {/* CONTEUDO */}
      <section>
        {tab === 'play' && (
          <LobbyBrowser friendIds={friendIdSet} onlineUserIds={onlineUserIds} />
        )}

        {tab === 'profile' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-brand-panel border border-brand-border rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black">{profile.username}</h2>
                <span className="text-sm font-bold text-violet-300">
                  Lv. {profile.global_level}
                </span>
              </div>
              <AvatarPreviewCanvas config={profile.avatar_config} heightClass="h-60" />
              <form onSubmit={handleSaveNick} className="flex gap-2">
                <input
                  value={nickInput}
                  onChange={(e) => setNickInput(e.target.value)}
                  maxLength={20}
                  placeholder="Alterar apelido..."
                  className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-brand-accent hover:bg-violet-500 text-xs font-bold"
                >
                  Atualizar
                </button>
              </form>
              {nickMsg && <p className="text-xs text-violet-300">{nickMsg}</p>}
            </div>

            <div className="bg-brand-panel border border-brand-border rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" /> Suas Badges por Jogo
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {minigames.map((mg) => {
                  const st = myStats.find((s) => s.minigame_id === mg.id);
                  const lv = st?.level ?? 1;
                  const tier = getBadgeTier(lv);
                  return (
                    <div
                      key={mg.id}
                      className={`rounded-xl border p-3 text-center ${tier.borderClass} ${tier.bgClass}`}
                    >
                      <div className="text-xs font-semibold text-zinc-200">{mg.name}</div>
                      <div className={`text-2xl font-black mt-1 ${tier.textClass}`}>{lv}</div>
                      <div className="text-[11px] text-zinc-400">
                        {tier.label} • {st?.xp ?? 0} XP
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'avatar' && (
          <AvatarEditor
            initialConfig={profile.avatar_config}
            catalog={catalog}
            ownedIds={ownedIds}
            onSaved={(cfg) => setProfile({ ...profile, avatar_config: cfg })}
            onGoToShop={() => setTab('shop')}
          />
        )}

        {tab === 'shop' && (
          <ShopPanel
            coins={profile.coins}
            catalog={catalog}
            ownedIds={ownedIds}
            onPurchased={(itemId, remaining) => {
              setOwnedIds((prev) => new Set([...Array.from(prev), itemId]));
              setProfile({ ...profile, coins: remaining });
            }}
          />
        )}

        {tab === 'friends' && (
          <FriendsPanel
            currentUserId={profile.id}
            friendships={friendships}
            onlineUserIds={onlineUserIds}
            onRefresh={() => loadFriendships(profile.id)}
            onViewProfile={(p) => setInspectProfile(p)}
            onOpenDM={(p) => {
              setActiveDmPeer(p);
              setTab('chat');
            }}
          />
        )}

        {tab === 'chat' && (
          <DirectChatPanel
            currentUserId={profile.id}
            peers={acceptedFriends}
            selectedPeer={activeDmPeer}
            onSelectPeer={setActiveDmPeer}
          />
        )}
      </section>

      {inspectProfile && (
        <PlayerCardModal
          profile={inspectProfile}
          currentUserId={profile.id}
          minigames={minigames}
          onClose={() => setInspectProfile(null)}
          onOpenDM={(p) => {
            setActiveDmPeer(p);
            setTab('chat');
          }}
        />
      )}
    </div>
  );
}
