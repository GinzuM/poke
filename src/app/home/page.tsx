'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  ShoppingBag,
  Users,
  MessageCircle,
  LogOut,
  Coins,
  KeyRound,
  Play,
  User,
} from 'lucide-react';
import {
  AvatarConfig,
  CatalogItem,
  NormalizedAvatarConfig,
  DirectMessage,
  Friendship,
  Minigame,
  Profile,
  ItemCategory,
} from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';
import { normalizeAvatarConfig, PREVIEW_BUDDY_2_AVATAR, PREVIEW_BUDDY_AVATAR } from '@/lib/catalog';
import { xpForNextLevel } from '@/lib/levels';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';
import { AvatarEditor } from '@/components/avatar/AvatarEditor';
import { ShopPanel } from '@/components/social/ShopPanel';
import { FriendsPanel } from '@/components/social/FriendsPanel';
import { DirectChatPanel } from '@/components/social/DirectChatPanel';
import { LobbyBrowser } from '@/components/lobby/LobbyBrowser';
import { PlayerCardModal } from '@/components/profile/PlayerCardModal';

type DrawerId = 'avatar' | 'shop' | 'friends' | 'chat' | null;

export default function HomePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [ownedIds, setOwnedIds] = useState<Set<string>>(new Set());
  const [minigames, setMinigames] = useState<Minigame[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  // Navegacao Arcade (Drawers laterais + Modal de Salas)
  const [activeDrawer, setActiveDrawer] = useState<DrawerId>(null);
  const [showLobbyBrowser, setShowLobbyBrowser] = useState<'browse' | 'create' | null>(null);
  const [inspectProfile, setInspectProfile] = useState<Profile | null>(null);

  // Provador ao vivo (Editor de Avatar + Loja)
  const [editorDraft, setEditorDraft] = useState<NormalizedAvatarConfig | null>(null);
  const [shopPreviewItem, setShopPreviewItem] = useState<CatalogItem | null>(null);
  // Cor escolhida no provador, uma por slot: trocar a cor da blusa nao
  // mexe na calca, no tenis nem no cabelo. null = cor salva no avatar.
  const [shopPreviewColors, setShopPreviewColors] = useState<{
    hairColor: string | null;
    topColor: string | null;
    bottomColor: string | null;
    shoesColor: string | null;
  }>({ hairColor: null, topColor: null, bottomColor: null, shoesColor: null });
  const [shopInitialFilter, setShopInitialFilter] = useState<'all' | 'emotes' | ItemCategory>('all');

  // Multi-chat 1v1 + contador de nao lidas por amigo
  const [activeDmPeer, setActiveDmPeer] = useState<Profile | null>(null);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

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
    const [profRes, catRes, invRes, mgRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).single(),
      supabase.from('catalog_items').select('*').order('price_coins', { ascending: true }),
      supabase.from('user_inventory').select('item_id').eq('user_id', uid),
      supabase.from('minigames').select('*').eq('is_active', true),
    ]);

    if (profRes.data) setProfile(profRes.data as Profile);
    if (catRes.data) setCatalog(catRes.data as CatalogItem[]);
    if (invRes.data) setOwnedIds(new Set(invRes.data.map((r: any) => r.item_id)));
    if (mgRes.data) setMinigames(mgRes.data as Minigame[]);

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

  // Presence global + Notificacao de DMs recebidas em tempo real
  useEffect(() => {
    if (!profile) return;
    const supabase = getSupabase();

    const presenceCh = supabase.channel('global_presence', {
      config: { presence: { key: profile.id } },
    });
    presenceCh
      .on('presence', { event: 'sync' }, () => {
        setOnlineUserIds(new Set(Object.keys(presenceCh.presenceState())));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceCh.track({ user_id: profile.id, username: profile.username });
        }
      });

    const dmNotifyCh = supabase
      .channel(`dm_inbox:${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `receiver_id=eq.${profile.id}`,
        },
        (payload) => {
          const msg = payload.new as DirectMessage;
          setUnreadCounts((prev) => ({
            ...prev,
            [msg.sender_id]: (prev[msg.sender_id] || 0) + 1,
          }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(presenceCh);
      supabase.removeChannel(dmNotifyCh);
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
  const onlineFriendsCount = useMemo(
    () => acceptedFriends.filter((f) => onlineUserIds.has(f.id)).length,
    [acceptedFriends, onlineUserIds]
  );

  const totalUnread = useMemo(
    () => Object.values(unreadCounts).reduce((acc, n) => acc + n, 0),
    [unreadCounts]
  );

  // Calcula configuracao exibida no palco 3D (normal / editor / provador da loja)
  const stageAvatarConfig = useMemo<NormalizedAvatarConfig | null>(() => {
    if (!profile) return null;
    if (activeDrawer === 'avatar' && editorDraft) return editorDraft;
    const base = normalizeAvatarConfig(profile.avatar_config);
    if (activeDrawer === 'shop' && shopPreviewItem) {
      if (shopPreviewItem.category === 'hair') base.hair = shopPreviewItem.id;
      if (shopPreviewItem.category === 'hair_color') base.hairColor = shopPreviewItem.id;
      if (shopPreviewItem.category === 'top') base.top = shopPreviewItem.id;
      if (shopPreviewItem.category === 'bottom') base.bottom = shopPreviewItem.id;
      if (shopPreviewItem.category === 'shoes') base.shoes = shopPreviewItem.id;
      if (shopPreviewItem.category === 'accessory') base.accessory = shopPreviewItem.id;
      if (shopPreviewItem.category === 'mood') base.mood = shopPreviewItem.id;
      // Cor do provador vale so para a peca em teste.
      if (shopPreviewItem.category === 'hair' && shopPreviewColors.hairColor)
        base.hairColor = shopPreviewColors.hairColor;
      if (shopPreviewItem.category === 'top' && shopPreviewColors.topColor)
        base.topColor = shopPreviewColors.topColor;
      if (shopPreviewItem.category === 'bottom' && shopPreviewColors.bottomColor)
        base.bottomColor = shopPreviewColors.bottomColor;
      if (shopPreviewItem.category === 'shoes' && shopPreviewColors.shoesColor)
        base.shoesColor = shopPreviewColors.shoesColor;
    }
    return base;
  }, [profile, activeDrawer, editorDraft, shopPreviewItem, shopPreviewColors]);

  const stagePokeAnim =
    activeDrawer === 'shop' &&
    shopPreviewItem &&
    (shopPreviewItem.category === 'poke' ||
      shopPreviewItem.category === 'emote' ||
      shopPreviewItem.category === 'group_emote')
      ? shopPreviewItem.id
      : null;

  const stageBuddyConfig =
    activeDrawer === 'shop' && shopPreviewItem?.category === 'poke'
      ? PREVIEW_BUDDY_AVATAR
      : null;

  const stageGroupConfigs =
    activeDrawer === 'shop' && shopPreviewItem?.category === 'group_emote' && stageAvatarConfig
      ? [PREVIEW_BUDDY_AVATAR, stageAvatarConfig, PREVIEW_BUDDY_2_AVATAR]
      : null;

  const shopPreviewColorId =
    shopPreviewItem?.category === 'hair'
      ? shopPreviewColors.hairColor ??
        normalizeAvatarConfig(profile?.avatar_config).hairColor
      : shopPreviewItem?.category === 'top'
      ? shopPreviewColors.topColor ??
        normalizeAvatarConfig(profile?.avatar_config).topColor
      : shopPreviewItem?.category === 'bottom'
      ? shopPreviewColors.bottomColor ??
        normalizeAvatarConfig(profile?.avatar_config).bottomColor
      : shopPreviewItem?.category === 'shoes'
      ? shopPreviewColors.shoesColor ??
        normalizeAvatarConfig(profile?.avatar_config).shoesColor
      : null;

  function handleShopPreviewColor(colorId: string) {
    if (!shopPreviewItem) return;
    const field =
      shopPreviewItem.category === 'hair'
        ? 'hairColor'
        : shopPreviewItem.category === 'top'
        ? 'topColor'
        : shopPreviewItem.category === 'bottom'
        ? 'bottomColor'
        : shopPreviewItem.category === 'shoes'
        ? 'shoesColor'
        : null;
    if (field) setShopPreviewColors((prev) => ({ ...prev, [field]: colorId }));
  }

  function toggleDrawer(id: DrawerId) {
    if (activeDrawer === id) {
      setActiveDrawer(null);
      setShopPreviewItem(null);
      setShopPreviewColors({ hairColor: null, topColor: null, bottomColor: null, shoesColor: null });
      setEditorDraft(null);
    } else {
      setShopPreviewItem(null);
      setShopPreviewColors({ hairColor: null, topColor: null, bottomColor: null, shoesColor: null });
      setEditorDraft(null);
      setActiveDrawer(id);
    }
  }

  async function handleLogout() {
    const supabase = getSupabase();
    await supabase.auth.signOut();
    router.replace('/');
  }

  if (!profile) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-xs font-bold text-zinc-400">
        Carregando palco...
      </div>
    );
  }

  const nextXp = xpForNextLevel(profile.global_level);
  const prevXp = (profile.global_level - 1) * (profile.global_level - 1) * 100;
  const xpPct = Math.min(100, Math.max(8, ((profile.global_xp - prevXp) / Math.max(1, nextXp - prevXp)) * 100));

  return (
    <main className={`relative h-[100dvh] w-screen overflow-hidden bg-[#090914] select-none ${activeDrawer ? 'bp-drawer-open' : ''}`}>
      {/* PALCO 3D FULLSCREEN */}
      <div className="absolute inset-0">
        <AvatarPreviewCanvas
          config={stageAvatarConfig}
          buddyConfig={stageBuddyConfig}
          groupConfigs={stageGroupConfigs}
          pokeAnimation={stagePokeAnim}
          shiftLeft={activeDrawer !== null}
          fullStage
        />
      </div>

      {/* BARRA SUPERIOR (ZERO SOBREPOSICAO EM LANDSCAPE E PORTRAIT) */}
      <header
        className="bp-topbar absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-2 px-3 py-2.5 pointer-events-none"
        style={{ paddingTop: 'max(0.65rem, env(safe-area-inset-top))' }}
      >
        {/* Card do Jogador (abre Cartao de Perfil / editar apelido) */}
        <button
          onClick={() => setInspectProfile(profile)}
          className="bp-player-card bp-icon-btn pointer-events-auto arcade-glass rounded-2xl px-2.5 py-1.5 min-h-[44px] flex items-center gap-2.5 hover:border-violet-400/60 transition max-w-[46%] sm:max-w-[54%]"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shrink-0">
            <User className="w-4 h-4 text-white" />
          </div>
          <div className="text-left min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-black text-xs sm:text-sm truncate">{profile.username}</span>
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 shrink-0">
                LV {profile.global_level}
              </span>
            </div>
            <div className="w-24 sm:w-28 h-1.5 rounded-full bg-white/10 mt-1 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-amber-400"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
        </button>

        {/* Status direita: Moedas + Amigos Online + DMs + Sair */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={() => toggleDrawer('shop')}
            className="bp-icon-btn arcade-glass rounded-full px-3 min-h-[44px] flex items-center gap-1.5 text-amber-300 font-black text-xs hover:border-amber-400/50"
          >
            <Coins className="w-3.5 h-3.5" /> {profile.coins}
          </button>

          <button
            onClick={() => toggleDrawer('friends')}
            className="bp-icon-btn arcade-glass rounded-full px-2.5 min-h-[44px] min-w-[44px] justify-center flex items-center gap-1.5 text-xs font-bold hover:border-emerald-400/50"
            title="Amigos online"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <Users className="w-3.5 h-3.5 text-zinc-200" />
            <span>{onlineFriendsCount}</span>
          </button>

          <button
            onClick={() => toggleDrawer('chat')}
            className="bp-icon-btn relative arcade-glass rounded-full min-h-[44px] min-w-[44px] flex items-center justify-center hover:border-sky-400/50"
            title="Mensagens"
          >
            <MessageCircle className="w-4 h-4 text-zinc-200" />
            {totalUnread > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-black">
                {totalUnread}
              </span>
            )}
          </button>

          <button
            onClick={handleLogout}
            className="bp-icon-btn arcade-glass rounded-full min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
            title="Sair"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* DRAWER LATERAL DIREITO (AVATAR / LOJA / AMIGOS / CHAT 1v1 MULTI-CONVERSAS) */}
      {activeDrawer && (
        <aside className="drawer-panel">
          {activeDrawer === 'avatar' && (
            <AvatarEditor
              initialConfig={profile.avatar_config}
              catalog={catalog}
              ownedIds={ownedIds}
              coins={profile.coins}
              onPurchased={(itemId, remaining) => {
                setOwnedIds((prev) => new Set([...Array.from(prev), itemId]));
                setProfile({ ...profile, coins: remaining });
              }}
              onChangePreview={setEditorDraft}
              onSaved={(cfg) => setProfile({ ...profile, avatar_config: cfg })}
              onGoToShop={(category) => {
                setShopInitialFilter(
                  category === 'emote' || category === 'poke' || category === 'group_emote'
                    ? 'emotes'
                    : category &&
                      category !== 'clothes_color' &&
                      category !== 'hair_color' &&
                      category !== 'variant'
                    ? category
                    : 'all'
                );
                setShopPreviewItem(null);
                setEditorDraft(null);
                setActiveDrawer('shop');
              }}
              onClose={() => toggleDrawer(null)}
            />
          )}

          {activeDrawer === 'shop' && (
            <ShopPanel
              key={shopInitialFilter}
              initialFilter={shopInitialFilter}
              coins={profile.coins}
              catalog={catalog}
              ownedIds={ownedIds}
              previewItem={shopPreviewItem}
              onPreviewItem={setShopPreviewItem}
              previewColorId={shopPreviewColorId}
              onPreviewColor={handleShopPreviewColor}
              onPurchased={(itemId, remaining) => {
                setOwnedIds((prev) => new Set([...Array.from(prev), itemId]));
                setProfile({ ...profile, coins: remaining });
              }}
              onClose={() => toggleDrawer(null)}
            />
          )}

          {activeDrawer === 'friends' && (
            <FriendsPanel
              currentUserId={profile.id}
              friendships={friendships}
              onlineUserIds={onlineUserIds}
              onRefresh={() => loadFriendships(profile.id)}
              onViewProfile={(p) => setInspectProfile(p)}
              onOpenDM={(p) => {
                setActiveDmPeer(p);
                setActiveDrawer('chat');
              }}
              onClose={() => toggleDrawer(null)}
            />
          )}

          {activeDrawer === 'chat' && (
            <DirectChatPanel
              currentUserId={profile.id}
              peers={acceptedFriends}
              onlineUserIds={onlineUserIds}
              selectedPeer={activeDmPeer}
              unreadCounts={unreadCounts}
              onSelectPeer={setActiveDmPeer}
              onClearUnread={(peerId) =>
                setUnreadCounts((prev) => {
                  if (!prev[peerId]) return prev;
                  const next = { ...prev };
                  delete next[peerId];
                  return next;
                })
              }
              onViewProfile={(p) => setInspectProfile(p)}
              onClose={() => toggleDrawer(null)}
            />
          )}
        </aside>
      )}

      {/* DOCK INFERIOR HORIZONTAL (ZERO SOBREPOSICAO) */}
      <footer
        className="bp-dock absolute bottom-0 inset-x-0 z-20 px-2 sm:px-3 pb-3 flex items-end justify-between gap-1.5 sm:gap-2 pointer-events-none"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        {/* Botoes de menu esquerda */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {[
            { id: 'avatar' as DrawerId, label: 'Avatar', icon: <Sparkles className="w-4 h-4 text-violet-300" /> },
            { id: 'shop' as DrawerId, label: 'Loja', icon: <ShoppingBag className="w-4 h-4 text-amber-300" /> },
            { id: 'friends' as DrawerId, label: 'Amigos', icon: <Users className="w-4 h-4 text-emerald-300" /> },
            { id: 'chat' as DrawerId, label: 'Chat', icon: <MessageCircle className="w-4 h-4 text-sky-300" /> },
          ].map((btn) => {
            const active = activeDrawer === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => toggleDrawer(btn.id)}
                className={`bp-dock-btn arcade-glass w-11 h-14 min-[420px]:w-14 sm:w-16 rounded-2xl flex flex-col items-center justify-center gap-1 transition ${
                  active
                    ? 'border-violet-400 bg-violet-600/35 ring-1 ring-violet-400/60'
                    : 'hover:border-white/30'
                }`}
              >
                {btn.icon}
                <span className="text-[9px] font-black uppercase tracking-wide">{btn.label}</span>
              </button>
            );
          })}
        </div>

        {/* Cluster Jogar direita (some quando drawer esta aberto em tela pequena) */}
        <div
          className={`pointer-events-auto items-center gap-2 ${
            activeDrawer ? 'hidden md:flex' : 'flex'
          }`}
        >
          <button
            onClick={() => setShowLobbyBrowser('browse')}
            className="bp-dock-btn arcade-glass h-14 w-11 min-[420px]:w-auto min-[420px]:px-3.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 hover:border-violet-400/60 transition"
          >
            <KeyRound className="w-4 h-4 text-zinc-200" />
            <span className="hidden min-[420px]:block text-[9px] font-black uppercase">Código</span>
          </button>

          <button
            onClick={() => setShowLobbyBrowser('browse')}
            className="bp-play-btn h-14 px-4 min-[420px]:px-6 sm:px-8 rounded-2xl arcade-btn-gold font-black text-sm sm:text-base uppercase tracking-wider flex items-center gap-2"
          >
            <Play className="w-5 h-5 fill-current" /> Jogar
          </button>
        </div>
      </footer>

      <div className="bp-version">BuddyPoke v4 · 20/12</div>

      {/* MODAL DE SALAS / CRIAR PARTIDA */}
      {showLobbyBrowser && (
        <LobbyBrowser
          friendIds={friendIdSet}
          onlineUserIds={onlineUserIds}
          initialTab={showLobbyBrowser}
          onClose={() => setShowLobbyBrowser(null)}
        />
      )}

      {/* MODAL CARTAO DE PERFIL (edicao de apelido liberada apenas no proprio perfil pela Home) */}
      {inspectProfile && (
        <PlayerCardModal
          profile={inspectProfile}
          currentUserId={profile.id}
          minigames={minigames}
          allowEditUsername={inspectProfile.id === profile.id}
          onClose={() => setInspectProfile(null)}
          onUsernameUpdated={(newUsername) => {
            setProfile((p) => (p ? { ...p, username: newUsername, username_customized: true } : p));
            setInspectProfile((p) => (p ? { ...p, username: newUsername } : p));
          }}
          onOpenDM={(target) => {
            setActiveDmPeer(target);
            setActiveDrawer('chat');
          }}
        />
      )}
    </main>
  );
}
